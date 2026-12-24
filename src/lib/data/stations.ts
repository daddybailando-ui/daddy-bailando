import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { songDisplayTitle } from "@/lib/data/song-label";
import {
  accounts,
  orders,
  playlists,
  songCredits,
  songs,
  stationPlayReports,
  stationRegistrations,
  stations,
} from "@/lib/db/schema";
import { csvRow } from "@/lib/shop/csv";

export type StationRow = typeof stations.$inferSelect;

/**
 * Approves a station registration (FR-IND-09, FR-IND-11): creates the station and gives the contact's
 * account the station role. If nobody has signed in with that email yet, the account is created
 * without a login and is joined to the first sign-in with the same address (see upsertAccount).
 * Running it twice is safe, and it brings back a station that was revoked earlier.
 */
export async function approveStation(db: Db, registrationId: string): Promise<StationRow | null> {
  return db.transaction(async (tx) => {
    const [registration] = await tx
      .select()
      .from(stationRegistrations)
      .where(eq(stationRegistrations.id, registrationId))
      .limit(1);
    if (!registration) return null;

    const email = registration.email.trim().toLowerCase();

    let [station] = registration.stationId
      ? await tx.select().from(stations).where(eq(stations.id, registration.stationId)).limit(1)
      : [];
    if (!station) {
      [station] = await tx
        .insert(stations)
        .values({
          name: registration.name,
          website: registration.website,
          type: registration.type,
          country: registration.country,
          contactName: registration.contactName,
          email,
        })
        .returning();
    }
    if (!station) throw new Error("Station insert failed");

    let [account] = await tx.select().from(accounts).where(eq(sql`lower(${accounts.email})`, email)).limit(1);
    if (!account) {
      [account] = await tx
        .insert(accounts)
        .values({ email, name: registration.contactName, role: "station" })
        .returning();
    } else if (account.role === "listener") {
      [account] = await tx.update(accounts).set({ role: "station" }).where(eq(accounts.id, account.id)).returning();
    }
    // An administrator keeps the admin role; the station link is still saved.

    [station] = await tx
      .update(stations)
      .set({ accountId: account?.id ?? null, revokedAt: null })
      .where(eq(stations.id, station.id))
      .returning();
    await tx
      .update(stationRegistrations)
      .set({ stationId: station?.id ?? null })
      .where(eq(stationRegistrations.id, registrationId));
    return station ?? null;
  });
}

/**
 * Removes a station's access (FR-IND-12). An account that only existed for the station is deleted;
 * one that also has playlists or orders goes back to a normal listener account. The station and its
 * play reports stay for Carl's records.
 */
export async function revokeStation(db: Db, stationId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [station] = await tx.select().from(stations).where(eq(stations.id, stationId)).limit(1);
    if (!station) return false;
    await tx.update(stations).set({ revokedAt: new Date(), accountId: null }).where(eq(stations.id, stationId));

    if (station.accountId) {
      const [account] = await tx.select().from(accounts).where(eq(accounts.id, station.accountId)).limit(1);
      if (account && account.role === "station") {
        const [list] = await tx.select({ id: playlists.id }).from(playlists).where(eq(playlists.accountId, account.id)).limit(1);
        const [order] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.accountId, account.id)).limit(1);
        if (list || order) {
          await tx.update(accounts).set({ role: "listener" }).where(eq(accounts.id, account.id));
        } else {
          await tx.delete(accounts).where(eq(accounts.id, account.id));
        }
      }
    }
    return true;
  });
}

/** The active station for a signed-in account, or null. The account always comes from the session. */
export async function getStationForAccount(db: Db, account: { id: string; role: string }): Promise<StationRow | null> {
  if (account.role !== "station" && account.role !== "admin") return null;
  const [station] = await db
    .select()
    .from(stations)
    .where(and(eq(stations.accountId, account.id), isNull(stations.revokedAt)))
    .limit(1);
  return station ?? null;
}

export type StationSong = {
  id: string;
  slug: string;
  catalogueId: string;
  title: string;
  versionLabel: string | null;
  isrc: string | null;
  lengthSeconds: number;
  introSeconds: number | null;
  endingType: "fade" | "cold" | null;
  language: string;
  explicit: boolean;
  /** Formats that have a download file ready (m4a, mp3, wav). */
  formats: string[];
  credits: Array<{ role: string; name: string }>;
};

/** FR-IND-11: published songs with the broadcast details, versions (instrumental, clean) as own rows. */
export async function listStationSongs(db: Db): Promise<StationSong[]> {
  const rows = await db
    .select({
      id: songs.id,
      slug: songs.slug,
      catalogueId: songs.catalogueId,
      title: songs.title,
      versionLabel: songs.versionLabel,
      isrc: songs.isrc,
      lengthSeconds: songs.lengthSeconds,
      introSeconds: songs.introSeconds,
      endingType: songs.endingType,
      language: songs.language,
      explicit: songs.explicit,
      masterKeys: songs.masterKeys,
    })
    .from(songs)
    .where(eq(songs.status, "published"))
    .orderBy(asc(songs.title), asc(songs.versionLabel));
  if (rows.length === 0) return [];

  const credits = await db
    .select({ songId: songCredits.songId, role: songCredits.role, name: songCredits.name })
    .from(songCredits)
    .where(inArray(songCredits.songId, rows.map((row) => row.id)))
    .orderBy(asc(songCredits.position));
  const bySong = new Map<string, Array<{ role: string; name: string }>>();
  for (const credit of credits) {
    const list = bySong.get(credit.songId) ?? [];
    list.push({ role: credit.role, name: credit.name });
    bySong.set(credit.songId, list);
  }

  return rows.map(({ masterKeys, ...row }) => ({
    ...row,
    formats: Object.keys(masterKeys).sort(),
    credits: bySong.get(row.id) ?? [],
  }));
}

/** The private file for a download, only for a published song and a format that exists. Never a browser path. */
export async function stationDownloadTarget(
  db: Db,
  songId: string,
  format: string,
): Promise<{ key: string; filename: string } | null> {
  const [song] = await db
    .select({
      title: songs.title,
      catalogueId: songs.catalogueId,
      versionLabel: songs.versionLabel,
      masterKeys: songs.masterKeys,
    })
    .from(songs)
    .where(and(eq(songs.id, songId), eq(songs.status, "published")))
    .limit(1);
  const key = song?.masterKeys[format];
  if (!song || !key) return null;
  const label = songDisplayTitle(song.title, song.versionLabel);
  return { key, filename: `${label} - ${song.catalogueId}.${format}`.replace(/[\\/:*?"<>|]/g, "") };
}

export function formatLength(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

const CUE_HEADER = [
  "catalogue_id",
  "title",
  "version",
  "artist",
  "isrc",
  "length",
  "intro_seconds",
  "ending",
  "language",
  "explicit",
  "credits",
] as const;

/** FR-IND-11: cue sheet for the whole catalogue as CSV (UTF-8 with a byte order mark so Excel reads it). */
export function cueSheetCsv(list: ReadonlyArray<StationSong>): string {
  const lines = [csvRow(CUE_HEADER)];
  for (const song of list) {
    lines.push(
      csvRow([
        song.catalogueId,
        song.title,
        song.versionLabel,
        "Daddy Bailando",
        song.isrc,
        formatLength(song.lengthSeconds),
        song.introSeconds,
        song.endingType,
        song.language,
        song.explicit ? "yes" : "no",
        song.credits.map((credit) => `${credit.role}: ${credit.name}`).join("; "),
      ]),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export type PlayReportInput = { songId: string; playedOn: string; plays: number; programme?: string | null };

export type PlayReportError = "invalid" | "unknown_song";

/** FR-IND-11 play report form. Station and song ids are checked on the server; the station comes from the session. */
export async function createPlayReport(
  db: Db,
  station: Pick<StationRow, "id">,
  input: PlayReportInput,
): Promise<{ ok: true; id: string } | { ok: false; error: PlayReportError }> {
  const [song] = await db
    .select({ id: songs.id })
    .from(songs)
    .where(and(eq(songs.id, input.songId), eq(songs.status, "published")))
    .limit(1);
  if (!song) return { ok: false, error: "unknown_song" };
  const [row] = await db
    .insert(stationPlayReports)
    .values({
      stationId: station.id,
      songId: song.id,
      playedOn: input.playedOn,
      plays: input.plays,
      programme: input.programme?.trim() || null,
    })
    .returning({ id: stationPlayReports.id });
  if (!row) return { ok: false, error: "invalid" };
  return { ok: true, id: row.id };
}

export type PlayReportRow = {
  id: string;
  playedOn: string;
  plays: number;
  programme: string | null;
  songTitle: string;
  versionLabel: string | null;
};

export async function listPlayReports(db: Db, stationId: string, limit = 50): Promise<PlayReportRow[]> {
  return db
    .select({
      id: stationPlayReports.id,
      playedOn: stationPlayReports.playedOn,
      plays: stationPlayReports.plays,
      programme: stationPlayReports.programme,
      songTitle: songs.title,
      versionLabel: songs.versionLabel,
    })
    .from(stationPlayReports)
    .innerJoin(songs, eq(songs.id, stationPlayReports.songId))
    .where(eq(stationPlayReports.stationId, stationId))
    .orderBy(desc(stationPlayReports.playedOn), desc(stationPlayReports.createdAt))
    .limit(limit);
}

export type AdminStationRow = StationRow & { reportCount: number };

/** Admin list of stations with how many play reports each has sent. */
export async function listStationsAdmin(db: Db): Promise<AdminStationRow[]> {
  const rows = await db.select().from(stations).orderBy(desc(stations.createdAt));
  if (rows.length === 0) return [];
  const counts = await db
    .select({ stationId: stationPlayReports.stationId, n: sql<number>`count(*)::int` })
    .from(stationPlayReports)
    .groupBy(stationPlayReports.stationId);
  const byStation = new Map(counts.map((row) => [row.stationId, row.n]));
  return rows.map((row) => ({ ...row, reportCount: byStation.get(row.id) ?? 0 }));
}
