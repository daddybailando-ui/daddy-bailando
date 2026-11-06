import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { accounts, playlists, songCredits, songs, stationRegistrations, stations } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { buildPdf } from "@/lib/pdf/simple-pdf";
import { playReportSchema } from "@/lib/validation/station-report";
import { createSong } from "./songs-admin";
import { songInputSchema } from "@/lib/validation/song";
import {
  approveStation,
  createPlayReport,
  cueSheetCsv,
  getStationForAccount,
  listPlayReports,
  listStationSongs,
  revokeStation,
  stationDownloadTarget,
} from "./stations";

const actor = { email: "carl@example.com" };

async function registration(db: Db, email: string, name = "Radio Sol") {
  const [row] = await db
    .insert(stationRegistrations)
    .values({ name, type: "FM", country: "Spain", contactName: "Ana", email })
    .returning();
  if (!row) throw new Error("no registration");
  return row;
}

async function publishedSong(db: Db, title: string, extra: Partial<typeof songs.$inferInsert> = {}) {
  const song = await createSong(db, actor, songInputSchema.parse({ title, style: "Reggae" }));
  await db.update(songs).set({ status: "published", ...extra }).where(eq(songs.id, song.id));
  return song;
}

describe("station area (FR-IND-11, FR-IND-12)", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);

  it("approving creates the station and an account with the station role, and is safe to repeat", async () => {
    const reg = await registration(db, "Ana@RadioSol.example");
    const station = await approveStation(db, reg.id);
    expect(station?.email).toBe("ana@radiosol.example");
    const again = await approveStation(db, reg.id);
    expect(again?.id).toBe(station?.id);

    const [account] = await db.select().from(accounts).where(eq(accounts.id, station?.accountId ?? ""));
    expect(account).toMatchObject({ role: "station", authUserId: null });
    expect(await getStationForAccount(db, account!)).toMatchObject({ id: station?.id });
  });

  it("an existing listener account becomes the station account", async () => {
    const [listener] = await db.insert(accounts).values({ email: "mix@radio.example", role: "listener" }).returning();
    const station = await approveStation(db, (await registration(db, "mix@radio.example", "Mix FM")).id);
    expect(station?.accountId).toBe(listener?.id);
    const [after] = await db.select().from(accounts).where(eq(accounts.id, listener!.id));
    expect(after?.role).toBe("station");
  });

  it("revoking removes the access: a station-only account is deleted, one with playlists goes back to listener", async () => {
    const onlyStation = await approveStation(db, (await registration(db, "gone@radio.example", "Gone FM")).id);
    const accountId = onlyStation?.accountId ?? "";
    expect(await revokeStation(db, onlyStation!.id)).toBe(true);
    expect(await db.select().from(accounts).where(eq(accounts.id, accountId))).toHaveLength(0);
    const [kept] = await db.select().from(stations).where(eq(stations.id, onlyStation!.id));
    expect(kept?.revokedAt).not.toBeNull();

    const [listener] = await db.insert(accounts).values({ email: "fan@radio.example", role: "listener" }).returning();
    await db.insert(playlists).values({ accountId: listener!.id, title: "Mine" });
    const withLists = await approveStation(db, (await registration(db, "fan@radio.example", "Fan FM")).id);
    await revokeStation(db, withLists!.id);
    const [demoted] = await db.select().from(accounts).where(eq(accounts.id, listener!.id));
    expect(demoted?.role).toBe("listener");
    expect(await getStationForAccount(db, demoted!)).toBeNull();
  });

  it("a plain listener never gets a station", async () => {
    const [listener] = await db.insert(accounts).values({ email: "plain@example.com" }).returning();
    expect(await getStationForAccount(db, listener!)).toBeNull();
  });

  it("lists published songs with broadcast details and builds a safe cue sheet", async () => {
    const song = await publishedSong(db, "=Cmd Song", {
      isrc: "ES1234500001",
      lengthSeconds: 185,
      introSeconds: 8,
      endingType: "fade",
      language: "es",
      explicit: false,
      masterKeys: { wav: "masters/x.wav", mp3: "masters/x.mp3" },
    });
    await db.insert(songCredits).values({ songId: song.id, role: "Lyrics", name: "Carl", position: 0 });
    const draft = await createSong(db, actor, songInputSchema.parse({ title: "Hidden Draft", style: "Reggae" }));

    const list = await listStationSongs(db);
    const found = list.find((item) => item.id === song.id);
    expect(found).toMatchObject({ isrc: "ES1234500001", introSeconds: 8, endingType: "fade", formats: ["mp3", "wav"] });
    expect(list.find((item) => item.id === draft.id)).toBeUndefined();

    const csv = cueSheetCsv(list);
    expect(csv.startsWith("\uFEFFcatalogue_id,title,version")).toBe(true);
    expect(csv).toContain("'=Cmd Song");
    expect(csv).toContain("3:05");
    expect(csv).toContain("Lyrics: Carl");
  });

  it("looks download files up on the server, only for published songs and existing formats", async () => {
    const song = await publishedSong(db, "Download Me", { masterKeys: { mp3: "masters/dl.mp3" } });
    const draft = await createSong(db, actor, songInputSchema.parse({ title: "Draft Dl", style: "Reggae" }));
    await db.update(songs).set({ masterKeys: { mp3: "masters/draft.mp3" } }).where(eq(songs.id, draft.id));

    expect(await stationDownloadTarget(db, song.id, "mp3")).toEqual({
      key: "masters/dl.mp3",
      filename: `Download Me - ${song.catalogueId}.mp3`,
    });
    expect(await stationDownloadTarget(db, song.id, "wav")).toBeNull();
    expect(await stationDownloadTarget(db, draft.id, "mp3")).toBeNull();
  });

  it("saves play reports for the station and rejects unpublished songs", async () => {
    const station = await approveStation(db, (await registration(db, "rep@radio.example", "Report FM")).id);
    const song = await publishedSong(db, "Reported Song");
    const draft = await createSong(db, actor, songInputSchema.parse({ title: "Reported Draft", style: "Reggae" }));

    const ok = await createPlayReport(db, station!, { songId: song.id, playedOn: "2026-11-01", plays: 3, programme: " Morning show " });
    expect(ok.ok).toBe(true);
    expect(await createPlayReport(db, station!, { songId: draft.id, playedOn: "2026-11-01", plays: 1 })).toEqual({
      ok: false,
      error: "unknown_song",
    });
    const rows = await listPlayReports(db, station!.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ plays: 3, programme: "Morning show", songTitle: "Reported Song", playedOn: "2026-11-01" });
  });

  it("validates the play report form", () => {
    const base = { songId: "6f1c2f0e-8f0b-4c53-9f0e-3f1b7f4c9a11", playedOn: "2026-11-01", plays: 2 };
    expect(playReportSchema.safeParse(base).success).toBe(true);
    expect(playReportSchema.safeParse({ ...base, playedOn: "2026-02-31" }).success).toBe(false);
    expect(playReportSchema.safeParse({ ...base, playedOn: "2999-01-01" }).success).toBe(false);
    expect(playReportSchema.safeParse({ ...base, plays: 0 }).success).toBe(false);
    expect(playReportSchema.safeParse({ ...base, plays: 1001 }).success).toBe(false);
    expect(playReportSchema.safeParse({ ...base, songId: "../etc/passwd" }).success).toBe(false);
  });

  it("writes a readable PDF with a valid cross-reference table", () => {
    const blocks = Array.from({ length: 120 }, (_, index) => ({ text: `Line ${index} with (brackets) and Ünïcode`, style: "small" as const }));
    const pdf = buildPdf([{ text: "Title", style: "title" }, ...blocks], { title: "Test" });
    const text = pdf.toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect((text.match(/\/Type \/Page /g) ?? []).length).toBeGreaterThan(1);
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    expect(text).toContain("\\(brackets\\)");
  });
});
