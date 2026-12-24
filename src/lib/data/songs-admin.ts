import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { queryRows } from "@/lib/db/query";
import {
  auditLog,
  audioJobs,
  collectionSongs,
  downloadTokens,
  licenceRequests,
  orderItems,
  platformLinks,
  playEvents,
  playlistItems,
  shortLinks,
  songCredits,
  songs,
  stationDownloads,
  stationPlayReports,
  type SongRow,
} from "@/lib/db/schema";
import { songFormats, type SongInput } from "@/lib/validation/song";
import { SINGLE_PRICE_CENTS } from "@/lib/shop/prices";
import { selectAlbumDownloadFormats } from "@/lib/shop/album-formats";
import { PublishBlockedError, publishBlockers, type PublishBlocker } from "./publish";
import { formatCatalogueId, generateShortCode, slugify } from "./slug";
import { lockSongRows } from "./song-locking";

export type Actor = { email: string };

export async function writeAudit(
  db: Db,
  actor: Actor,
  action: string,
  target: string | null,
  details?: Record<string, unknown>,
): Promise<void> {
  await db.insert(auditLog).values({ actor: actor.email, action, target, details: details ?? null });
}

async function nextCatalogueNumber(db: Db): Promise<number> {
  const rows = await queryRows<{ next: number | string }>(
    db,
    sql`select coalesce(max(substring(catalogue_id from 4)::int), 0) + 1 as next from songs`,
  );
  return Number(rows[0]?.next ?? 1);
}

async function uniqueSlug(db: Db, base: string, ignoreId?: string): Promise<string> {
  const root = base || "song";
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
    const [existing] = await db.select({ id: songs.id }).from(songs).where(eq(songs.slug, candidate)).limit(1);
    if (!existing || existing.id === ignoreId) return candidate;
  }
  return `${root}-${Date.now()}`;
}

async function ensureShortLink(db: Db, songId: string): Promise<void> {
  const [existing] = await db.select({ id: shortLinks.id }).from(shortLinks).where(eq(shortLinks.songId, songId)).limit(1);
  if (existing) return;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      await db.insert(shortLinks).values({ songId, code: generateShortCode() });
      return;
    } catch {
      // code collision: try another
    }
  }
  throw new Error("Could not generate a unique short code");
}

async function replaceChildren(db: Db, songId: string, input: SongInput): Promise<void> {
  await db.delete(songCredits).where(eq(songCredits.songId, songId));
  if (input.credits.length > 0) {
    await db.insert(songCredits).values(
      input.credits.map((credit, position) => ({ songId, role: credit.role, name: credit.name, position })),
    );
  }
  await db.delete(platformLinks).where(eq(platformLinks.songId, songId));
  if (input.platformLinks.length > 0) {
    await db.insert(platformLinks).values(
      input.platformLinks.map((link) => ({ songId, platform: link.platform, url: link.url })),
    );
  }
}

/** A version follows its parent. A new song with no parent is a single until it is filed as an album track. */
async function roleForParent(db: Db, parentSongId: string | null): Promise<"single" | "album_track" | null> {
  if (!parentSongId) return null;
  const [parent] = await db
    .select({ catalogueRole: songs.catalogueRole })
    .from(songs)
    .where(eq(songs.id, parentSongId))
    .limit(1);
  return parent?.catalogueRole === "album_track" ? "album_track" : "single";
}

function rowValues(input: SongInput) {
  return {
    title: input.title,
    style: input.style,
    mood: input.mood ?? null,
    language: input.language,
    story: input.story ?? null,
    lyrics: input.lyrics ?? null,
    productionType: input.productionType ?? null,
    isrc: input.isrc ?? null,
    explicit: input.explicit,
    introSeconds: input.introSeconds ?? null,
    endingType: input.endingType ?? null,
    priceCents: SINGLE_PRICE_CENTS,
    formats: input.formats,
    cdPriceCents: input.cdPriceCents ?? null,
    releaseAt: input.releaseAt ? new Date(input.releaseAt) : null,
    featured: input.featured,
    rightsConfirmed: input.rightsConfirmed,
    rightsHolder: input.rightsHolder ?? null,
    youtubeId: input.youtubeId ?? null,
    versionLabel: input.versionLabel ?? null,
    parentSongId: input.parentSongId ?? null,
  };
}

/** Creates a song. Always starts as a draft; publishing goes through setStatus so the rules apply. */
export async function createSong(db: Db, actor: Actor, input: SongInput): Promise<SongRow> {
  const slug = await uniqueSlug(db, slugify([input.title, input.versionLabel].filter(Boolean).join(" ")));
  const catalogueRole = (await roleForParent(db, input.parentSongId ?? null)) ?? "single";
  const created = await db.transaction(async (tx) => {
    const catalogueNumber = await nextCatalogueNumber(tx as unknown as Db);
    const [row] = await tx
      .insert(songs)
      .values({
        ...rowValues(input),
        slug,
        catalogueId: formatCatalogueId(catalogueNumber),
        status: "draft",
        catalogueRole,
      })
      .returning();
    if (!row) throw new Error("Song insert failed");
    await replaceChildren(tx as unknown as Db, row.id, input);
    await ensureShortLink(tx as unknown as Db, row.id);
    return row;
  });
  await writeAudit(db, actor, "song.create", created.id, { title: created.title });
  if (input.status !== "draft") return setStatus(db, actor, created.id, input.status);
  return created;
}

export async function updateSong(db: Db, actor: Actor, id: string, input: SongInput): Promise<SongRow> {
  return db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const [current] = await lockSongRows(txDb, [id], "update");
    if (!current) throw new Error("Song not found");
    if (current.archivedAt) throw new Error("Archived songs cannot be edited");
    const versionRole = await roleForParent(txDb, input.parentSongId ?? null);
    await tx
      .update(songs)
      .set(versionRole ? { ...rowValues(input), catalogueRole: versionRole } : rowValues(input))
      .where(eq(songs.id, id));
    await replaceChildren(txDb, id, input);
    const [updated] = await tx.select().from(songs).where(eq(songs.id, id)).limit(1);
    if (!updated) throw new Error("Song not found");
    await writeAudit(txDb, actor, "song.update", id, { title: input.title });

    if (input.status !== current.status) {
      if (input.status !== "draft") {
        const blockers = publishBlockers(updated, input.status);
        if (blockers.length > 0) throw new PublishBlockedError(blockers);
      }
      const [statusUpdated] = await tx
        .update(songs)
        .set({ status: input.status })
        .where(eq(songs.id, id))
        .returning();
      if (!statusUpdated) throw new Error("Song not found");
      await writeAudit(txDb, actor, `song.${input.status === "draft" ? "unpublish" : input.status}`, id);
      return statusUpdated;
    }

    return updated;
  });
}

/** FR-ADM-04 and FR-ADM-05: publishing and scheduling are blocked until the rules pass. */
export async function setStatus(
  db: Db,
  actor: Actor,
  id: string,
  status: "draft" | "scheduled" | "published",
): Promise<SongRow> {
  return db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const [song] = await lockSongRows(txDb, [id], "update");
    if (!song) throw new Error("Song not found");
    if (song.archivedAt) throw new Error("Archived songs cannot be changed");
    if (status !== "draft") {
      const blockers = publishBlockers(song, status);
      if (blockers.length > 0) throw new PublishBlockedError(blockers);
    }
    const [updated] = await tx.update(songs).set({ status }).where(eq(songs.id, id)).returning();
    if (!updated) throw new Error("Song not found");
    await writeAudit(txDb, actor, `song.${status === "draft" ? "unpublish" : status}`, id);
    return updated;
  });
}

export type BulkAction = "publish" | "unpublish" | "feature" | "unfeature";

export type BulkResult = { id: string; ok: boolean; blockers?: PublishBlocker[]; error?: string };

/** FR-ADM-01: bulk publish, unpublish and feature. One failing song does not stop the others. */
export async function bulkAction(db: Db, actor: Actor, ids: string[], action: BulkAction): Promise<BulkResult[]> {
  const results: BulkResult[] = [];
  if (action === "feature" || action === "unfeature") {
    if (action === "feature") {
      const targetId = ids[0];
      if (!targetId) return results;
      const targetResult = await db.transaction(async (tx) => {
        const txDb = tx as unknown as Db;
        const [target] = await lockSongRows(txDb, [targetId], "update");
        if (!target) return { id: targetId, ok: false, error: "Song not found" };
        if (target.archivedAt) return { id: targetId, ok: false, error: "Archived songs cannot be featured" };

        await tx.update(songs).set({ featured: false }).where(eq(songs.featured, true));
        await tx.update(songs).set({ featured: true }).where(eq(songs.id, targetId));
        await writeAudit(txDb, actor, "song.feature", null, { ids: [targetId] });
        return { id: targetId, ok: true };
      });
      return ids.map((id) =>
        id === targetId ? targetResult : { id, ok: false, error: "Only one song can be featured at a time" },
      );
    }
    await db
      .update(songs)
      .set({ featured: false })
      .where(and(inArray(songs.id, ids), isNull(songs.archivedAt)));
    await writeAudit(db, actor, `song.${action}`, null, { ids });
    return ids.map((id) => ({ id, ok: true }));
  }
  for (const id of ids) {
    try {
      await setStatus(db, actor, id, action === "publish" ? "published" : "draft");
      results.push({ id, ok: true });
    } catch (error) {
      if (error instanceof PublishBlockedError) results.push({ id, ok: false, blockers: error.blockers });
      else results.push({ id, ok: false, error: error instanceof Error ? error.message : "Failed" });
    }
  }
  return results;
}

export type AdminSongFilters = { q?: string; status?: SongRow["status"]; style?: string };

export async function listAdminSongs(db: Db, filters: AdminSongFilters = {}) {
  const conditions = [isNull(songs.archivedAt)];
  if (filters.status) conditions.push(eq(songs.status, filters.status));
  if (filters.style) conditions.push(eq(songs.style, filters.style));
  if (filters.q) {
    const pattern = `%${filters.q.replace(/[%_]/g, "")}%`;
    const search = or(ilike(songs.title, pattern), ilike(songs.catalogueId, pattern));
    if (search) conditions.push(search);
  }
  return db
    .select()
    .from(songs)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(songs.createdAt))
    .limit(500);
}

export async function listStyles(db: Db): Promise<string[]> {
  const rows = await db
    .selectDistinct({ style: songs.style })
    .from(songs)
    .where(isNull(songs.archivedAt))
    .orderBy(asc(songs.style));
  return rows.map((row) => row.style);
}

export async function getAdminSong(db: Db, id: string) {
  const [song] = await db.select().from(songs).where(and(eq(songs.id, id), isNull(songs.archivedAt))).limit(1);
  if (!song) return null;
  const [credits, links, short, jobs] = await Promise.all([
    db.select().from(songCredits).where(eq(songCredits.songId, id)).orderBy(asc(songCredits.position)),
    db.select().from(platformLinks).where(eq(platformLinks.songId, id)),
    db.select().from(shortLinks).where(eq(shortLinks.songId, id)).limit(1),
    db.select().from(audioJobs).where(eq(audioJobs.songId, id)).orderBy(desc(audioJobs.createdAt)).limit(5),
  ]);
  return { song, credits, links, shortLink: short[0] ?? null, jobs, blockers: publishBlockers(song) };
}

/**
 * Records the uploaded source and queues a background job for the worker (FR-ADM-02, FR-ADM-03).
 * The worker sets the cover key, stream copy, preview and peaks when it finishes.
 */
export async function queueProcessing(
  db: Db,
  actor: Actor,
  songId: string,
  kind: "audio" | "cover",
  sourceKey: string,
) {
  return db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const [song] = await lockSongRows(txDb, [songId], "update");
    if (!song) throw new Error("Song not found");
    if (song.archivedAt) throw new Error("Archived songs cannot be changed");
    if (kind === "audio") await tx.update(songs).set({ originalKey: sourceKey }).where(eq(songs.id, songId));
    const [job] = await tx.insert(audioJobs).values({ songId, kind, payload: sourceKey }).returning();
    if (!job) throw new Error("Audio job insert failed");
    await writeAudit(txDb, actor, `song.${kind}_uploaded`, songId, { sourceKey });
    return job;
  });
}

export type MasterRetryResult =
  | { ok: true; jobId: string; slug: string }
  | {
      ok: false;
      reason:
        | "not_found"
        | "missing_original"
        | "no_supported_format"
        | "already_available"
        | "in_progress"
        | "no_failed_job"
        | "job_changed";
    };

export async function retryFailedMasterJob(db: Db, actor: Actor, songId: string): Promise<MasterRetryResult> {
  return db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const [song] = await lockSongRows(txDb, [songId], "update");
    if (!song || song.archivedAt) return { ok: false, reason: "not_found" };
    if (!song.originalKey) return { ok: false, reason: "missing_original" };
    if (!songFormats.some((format) => song.formats.includes(format))) {
      return { ok: false, reason: "no_supported_format" };
    }
    if (selectAlbumDownloadFormats([song])) return { ok: false, reason: "already_available" };

    const [activeJob] = await tx
      .select({ id: audioJobs.id })
      .from(audioJobs)
      .where(
        and(
          eq(audioJobs.songId, songId),
          eq(audioJobs.kind, "masters"),
          inArray(audioJobs.status, ["queued", "running"]),
        ),
      )
      .limit(1);
    if (activeJob) return { ok: false, reason: "in_progress" };

    const [failedJob] = await tx
      .select({ id: audioJobs.id })
      .from(audioJobs)
      .where(and(eq(audioJobs.songId, songId), eq(audioJobs.kind, "masters"), eq(audioJobs.status, "failed")))
      .orderBy(desc(audioJobs.createdAt))
      .limit(1);
    if (!failedJob) return { ok: false, reason: "no_failed_job" };

    const [retriedJob] = await tx
      .update(audioJobs)
      .set({ status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
      .where(and(eq(audioJobs.id, failedJob.id), eq(audioJobs.status, "failed")))
      .returning({ id: audioJobs.id });
    if (!retriedJob) return { ok: false, reason: "job_changed" };

    await writeAudit(txDb, actor, "song.masters_retry", songId, { jobId: retriedJob.id });
    return { ok: true, jobId: retriedJob.id, slug: song.slug };
  });
}

export async function setRightsDocument(db: Db, actor: Actor, songId: string, key: string): Promise<void> {
  await db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const [song] = await lockSongRows(txDb, [songId], "update");
    if (!song) throw new Error("Song not found");
    if (song.archivedAt) throw new Error("Archived songs cannot be changed");
    await tx.update(songs).set({ rightsDocumentKey: key }).where(eq(songs.id, songId));
    await writeAudit(txDb, actor, "song.rights_document", songId, { key });
  });
}

export type ArchiveSongResult =
  | { ok: true; song: SongRow }
  | { ok: false; reason: "not_found" | "already_archived" };

export async function archiveSong(db: Db, actor: Actor, id: string): Promise<ArchiveSongResult> {
  return db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const [song] = await lockSongRows(txDb, [id], "update");
    if (!song) return { ok: false, reason: "not_found" };
    if (song.archivedAt) return { ok: false, reason: "already_archived" };

    const [archived] = await tx
      .update(songs)
      .set({ archivedAt: new Date(), status: "draft", featured: false })
      .where(eq(songs.id, id))
      .returning();
    if (!archived) return { ok: false, reason: "not_found" };
    await writeAudit(txDb, actor, "song.archive", id, { catalogueId: song.catalogueId, title: song.title });
    return { ok: true, song: archived };
  });
}

export type SongDeleteResult =
  | { ok: true; slug: string }
  | { ok: false; reason: "not_found" | "already_archived" | "linked"; linkedTo?: string[] };

export class SongDeleteOperationError extends Error {
  constructor(
    readonly phase: "storage" | "database",
    readonly slug: string,
    options?: ErrorOptions,
  ) {
    super("Could not complete song deletion", options);
  }
}

type SongDeleteReferences = {
  orders: number;
  downloads: number;
  albums: number;
  playlists: number;
  stationReports: number;
  playHistory: number;
  licenceRequests: number;
  stationDownloads: number;
  versions: number;
  sharedCovers: number;
};

async function songDeleteBlockers(db: Db, id: string, coverKey: string | null): Promise<string[]> {
  const rows = await queryRows<SongDeleteReferences>(
    db,
    sql`select
      (select count(*)::int from ${orderItems} where song_id = ${id}) as orders,
      (select count(*)::int from ${downloadTokens} where song_id = ${id}) as downloads,
      (select count(*)::int from ${collectionSongs} where song_id = ${id}) as albums,
      (select count(*)::int from ${playlistItems} where song_id = ${id}) as playlists,
      (select count(*)::int from ${stationPlayReports} where song_id = ${id}) as "stationReports",
      (select count(*)::int from ${playEvents} where song_id = ${id}) as "playHistory",
      (select count(*)::int from ${licenceRequests} where ${id}::uuid = any(song_ids)) as "licenceRequests",
      (select count(*)::int from ${stationDownloads} where ${id}::uuid = any(song_ids)) as "stationDownloads",
      (select count(*)::int from ${songs} where parent_song_id = ${id} or (id = ${id} and parent_song_id is not null)) as versions,
      (select
        (select count(*) from ${songs} where id <> ${id} and cover_key = ${coverKey}) +
        (select count(*) from collections where cover_key = ${coverKey})
      )::int as "sharedCovers"`,
  );
  const refs = rows[0];
  if (!refs) throw new Error("Could not check song references");
  return [
    [refs.orders, "orders or purchases"],
    [refs.downloads, "download records"],
    [refs.albums, "album links"],
    [refs.playlists, "playlists"],
    [refs.stationReports, "station play reports"],
    [refs.playHistory, "play history"],
    [refs.licenceRequests, "licence requests"],
    [refs.stationDownloads, "station downloads"],
    [refs.versions, "song versions"],
    [refs.sharedCovers, "shared cover usage"],
  ]
    .filter(([count]) => Number(count) > 0)
    .map(([, label]) => String(label));
}

async function quarantineSongAfterDeleteFailure(
  db: Db,
  actor: Actor,
  song: SongRow,
  phase: "storage" | "database",
): Promise<void> {
  const [quarantined] = await db
    .update(songs)
    .set({ archivedAt: new Date(), status: "draft", featured: false })
    .where(eq(songs.id, song.id))
    .returning({ id: songs.id });
  if (!quarantined) throw new Error("Could not quarantine the song after failed deletion");
  await writeAudit(db, actor, "song.delete_quarantined", song.id, {
    catalogueId: song.catalogueId,
    title: song.title,
    phase,
  });
}

export async function deleteSong(
  db: Db,
  actor: Actor,
  id: string,
  deleteFiles: (song: SongRow) => Promise<void>,
): Promise<SongDeleteResult> {
  const outcome = await db.transaction(async (tx) => {
    const txDb = tx as unknown as Db;
    const [song] = await lockSongRows(txDb, [id], "update");
    if (!song) return { result: { ok: false, reason: "not_found" } as const, failure: null };
    if (song.archivedAt) {
      return { result: { ok: false, reason: "already_archived" } as const, failure: null };
    }

    const linkedTo = await songDeleteBlockers(txDb, id, song.coverKey);
    if (linkedTo.length > 0) return { result: { ok: false, reason: "linked", linkedTo } as const, failure: null };

    try {
      await deleteFiles(song);
    } catch (error) {
      await quarantineSongAfterDeleteFailure(txDb, actor, song, "storage");
      return {
        result: { ok: false, reason: "not_found" } as const,
        failure: { phase: "storage" as const, cause: error, slug: song.slug },
      };
    }

    await tx.execute(sql`savepoint song_delete_row`);
    try {
      const [deleted] = await tx.delete(songs).where(eq(songs.id, id)).returning({ slug: songs.slug });
      if (!deleted) throw new Error("Song not found during deletion");
      await writeAudit(txDb, actor, "song.delete", id, { catalogueId: song.catalogueId, title: song.title });
      return { result: { ok: true, slug: deleted.slug } as const, failure: null };
    } catch (error) {
      await tx.execute(sql`rollback to savepoint song_delete_row`);
      await quarantineSongAfterDeleteFailure(txDb, actor, song, "database");
      return {
        result: { ok: false, reason: "not_found" } as const,
        failure: { phase: "database" as const, cause: error, slug: song.slug },
      };
    }
  });
  if (outcome.failure) {
    throw new SongDeleteOperationError(outcome.failure.phase, outcome.failure.slug, {
      cause: outcome.failure.cause,
    });
  }
  return outcome.result;
}
