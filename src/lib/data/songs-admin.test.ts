import { and, eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import {
  audioJobs,
  auditLog,
  collectionSongs,
  collections,
  downloadTokens,
  orderItems,
  orders,
  shortLinks,
  songs,
} from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { songInputSchema } from "@/lib/validation/song";
import { PublishBlockedError } from "./publish";
import {
  archiveSong,
  bulkAction,
  createSong,
  deleteSong,
  getAdminSong,
  listAdminSongs,
  retryFailedMasterJob,
  queueProcessing,
  setStatus,
  setRightsDocument,
  updateSong,
} from "./songs-admin";

const actor = { email: "carl@example.com" };

function input(title: string, extra: Record<string, unknown> = {}) {
  return songInputSchema.parse({ title, style: "Reggae", ...extra });
}

describe("song admin rules", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);

  it("creates drafts with a catalogue id, unique slug and short link", async () => {
    const first = await createSong(db, actor, input("Hello Sunshine"));
    const second = await createSong(db, actor, input("Hello Sunshine", { versionLabel: "Tropical Edit" }));
    expect(first.catalogueId).toBe("DB-001");
    expect(second.catalogueId).toBe("DB-002");
    expect(first.slug).toBe("hello-sunshine");
    expect(second.slug).toBe("hello-sunshine-tropical-edit");
    expect(first.status).toBe("draft");
    const [link] = await db.select().from(shortLinks).where(eq(shortLinks.songId, first.id));
    expect(link?.code).toHaveLength(6);
  });

  it("blocks publishing until the audio is ready and rights are confirmed (FR-ADM-04)", async () => {
    const song = await createSong(db, actor, input("Mama Loves Mambo"));
    await expect(setStatus(db, actor, song.id, "published")).rejects.toBeInstanceOf(PublishBlockedError);

    await db
      .update(songs)
      .set({
        lengthSeconds: 200,
        coverKey: "covers/x",
        streamKey: "songs/x/stream.m4a",
        previewKey: "songs/x/preview.m4a",
        peaksKey: "songs/x/peaks.json",
      })
      .where(eq(songs.id, song.id));

    // Still blocked: Rights confirmed is not ticked.
    await expect(setStatus(db, actor, song.id, "published")).rejects.toMatchObject({
      blockers: ["rights_confirmed"],
    });

    await updateSong(db, actor, song.id, input("Mama Loves Mambo", { rightsConfirmed: true }));
    const published = await setStatus(db, actor, song.id, "published");
    expect(published.status).toBe("published");
  });

  it("bulk publish reports each song and never stops at one failure", async () => {
    const a = await createSong(db, actor, input("Bulk A"));
    const results = await bulkAction(db, actor, [a.id], "publish");
    expect(results[0]?.ok).toBe(false);
    expect(results[0]?.blockers).toContain("stream_copy");
    expect(results[0]?.blockers).not.toContain("cover");
  });

  it("keeps a single featured release", async () => {
    const a = await createSong(db, actor, input("Feat A"));
    const b = await createSong(db, actor, input("Feat B"));
    await bulkAction(db, actor, [a.id], "feature");
    await bulkAction(db, actor, [b.id], "feature");
    const featured = await db.select().from(songs).where(eq(songs.featured, true));
    expect(featured.map((row) => row.id)).toEqual([b.id]);
  });

  it("does not clear the current feature when the selected song is archived", async () => {
    const current = await createSong(db, actor, input("Current Feature"));
    const archived = await createSong(db, actor, input("Archived Feature"));
    await bulkAction(db, actor, [current.id], "feature");
    await archiveSong(db, actor, archived.id);

    const result = await bulkAction(db, actor, [archived.id], "feature");

    expect(result).toEqual([{ id: archived.id, ok: false, error: "Archived songs cannot be featured" }]);
    const featured = await db.select().from(songs).where(eq(songs.featured, true));
    expect(featured.map((row) => row.id)).toEqual([current.id]);
  });

  it("requeues only a failed master job for a song without a ready download", async () => {
    const song = await createSong(db, actor, input("Retry Masters"));
    await db
      .update(songs)
      .set({ originalKey: `songs/${song.id}/original.wav`, formats: ["m4a", "mp3"], masterKeys: {} })
      .where(eq(songs.id, song.id));
    const [failedJob] = await db
      .insert(audioJobs)
      .values({ songId: song.id, kind: "masters", status: "failed", error: "temporary storage error" })
      .returning();
    if (!failedJob) throw new Error("Failed to create test master job");

    const result = await retryFailedMasterJob(db, actor, song.id);

    expect(result).toEqual({ ok: true, jobId: failedJob.id, slug: song.slug });
    const [retriedJob] = await db.select().from(audioJobs).where(eq(audioJobs.id, failedJob.id));
    expect(retriedJob).toMatchObject({
      status: "queued",
      error: null,
      startedAt: null,
      finishedAt: null,
    });
    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.target, song.id), eq(auditLog.action, "song.masters_retry")));
    expect(audit?.action).toBe("song.masters_retry");
  });

  it("does not requeue a master job while another one is active", async () => {
    const song = await createSong(db, actor, input("Active Masters"));
    await db
      .update(songs)
      .set({ originalKey: `songs/${song.id}/original.wav`, formats: ["m4a"], masterKeys: {} })
      .where(eq(songs.id, song.id));
    const [activeJob] = await db
      .insert(audioJobs)
      .values({ songId: song.id, kind: "masters", status: "running" })
      .returning();
    if (!activeJob) throw new Error("Failed to create active test master job");

    const result = await retryFailedMasterJob(db, actor, song.id);

    expect(result).toEqual({ ok: false, reason: "in_progress" });
    const [unchanged] = await db.select().from(audioJobs).where(eq(audioJobs.id, activeJob.id));
    expect(unchanged?.status).toBe("running");
  });

  it("does not retry masters when a supported download is already available", async () => {
    const song = await createSong(db, actor, input("Ready Masters"));
    await db
      .update(songs)
      .set({
        originalKey: `songs/${song.id}/original.wav`,
        formats: ["m4a", "mp3"],
        masterKeys: { m4a: `masters/${song.id}/ready.m4a` },
      })
      .where(eq(songs.id, song.id));
    await db.insert(audioJobs).values({ songId: song.id, kind: "masters", status: "failed", error: "old failure" });

    const result = await retryFailedMasterJob(db, actor, song.id);

    expect(result).toEqual({ ok: false, reason: "already_available" });
  });

  it("does not queue a master job when the song has no supported download format", async () => {
    const song = await createSong(db, actor, input("Unsupported Masters"));
    await db
      .update(songs)
      .set({ originalKey: `songs/${song.id}/original.wav`, formats: ["flac"], masterKeys: {} })
      .where(eq(songs.id, song.id));
    await db.insert(audioJobs).values({ songId: song.id, kind: "masters", status: "failed" });

    const result = await retryFailedMasterJob(db, actor, song.id);

    expect(result).toEqual({ ok: false, reason: "no_supported_format" });
  });

  it("deletes an unlinked song and writes an audit entry", async () => {
    const song = await createSong(db, actor, input("Safe Delete"));
    let cleanupCalls = 0;

    const result = await deleteSong(db, actor, song.id, async (row) => {
      expect(row.id).toBe(song.id);
      cleanupCalls += 1;
    });

    expect(result).toEqual({ ok: true, slug: song.slug });
    expect(cleanupCalls).toBe(1);
    expect(await db.select().from(songs).where(eq(songs.id, song.id))).toHaveLength(0);
    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.target, song.id), eq(auditLog.action, "song.delete")));
    expect(audit?.actor).toBe(actor.email);
  });

  it("blocks permanent deletion when the song has purchases or album links", async () => {
    const song = await createSong(db, actor, input("Linked Song"));
    const [order] = await db
      .insert(orders)
      .values({
        tokenHash: "linked-song-order",
        email: "listener@example.com",
        provider: "stripe",
        providerOrderId: "linked-song-order",
        amountCents: 129,
      })
      .returning();
    const [album] = await db.insert(collections).values({ title: "Album", slug: "linked-song-album" }).returning();
    if (!order || !album) throw new Error("Could not create linked song fixtures");
    await db.insert(orderItems).values({ orderId: order.id, songId: song.id, format: "m4a", priceCents: 129 });
    await db.insert(downloadTokens).values({
      orderId: order.id,
      songId: song.id,
      format: "m4a",
      tokenHash: "linked-song-download",
      expiresAt: new Date(Date.now() + 60_000),
      downloadsLeft: 1,
    });
    await db.insert(collectionSongs).values({ collectionId: album.id, songId: song.id });
    let cleanupCalls = 0;

    const result = await deleteSong(db, actor, song.id, async () => {
      cleanupCalls += 1;
    });

    expect(result).toEqual({
      ok: false,
      reason: "linked",
      linkedTo: ["orders or purchases", "download records", "album links"],
    });
    expect(cleanupCalls).toBe(0);
    expect(await db.select().from(songs).where(eq(songs.id, song.id))).toHaveLength(1);
  });

  it("quarantines a song when storage cleanup fails after removing some files", async () => {
    const song = await createSong(db, actor, input("Failed Storage Delete"));
    await db.update(songs).set({ status: "published", featured: true }).where(eq(songs.id, song.id));
    const removedFiles = ["songs/partial/original.wav"];

    await expect(
      deleteSong(db, actor, song.id, async () => {
        removedFiles.pop();
        throw new Error("Storage unavailable");
      }),
    ).rejects.toMatchObject({ phase: "storage" });
    expect(removedFiles).toHaveLength(0);
    const [survivor] = await db.select().from(songs).where(eq(songs.id, song.id));
    expect(survivor).toMatchObject({ status: "draft", featured: false });
    expect(survivor?.archivedAt).toBeInstanceOf(Date);
    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.target, song.id), eq(auditLog.action, "song.delete_quarantined")));
    expect(audit?.details).toMatchObject({ phase: "storage" });
  });

  it("quarantines a song when the database delete fails after storage cleanup", async () => {
    const song = await createSong(db, actor, input("Failed Database Delete"));
    await db.update(songs).set({ status: "published", featured: true }).where(eq(songs.id, song.id));
    await db.execute(
      sql`create table song_delete_test_reference (song_id uuid not null references songs(id))`,
    );
    await db.execute(sql`insert into song_delete_test_reference (song_id) values (${song.id})`);
    let cleanupCompleted = false;

    await expect(
      deleteSong(db, actor, song.id, async () => {
        cleanupCompleted = true;
      }),
    ).rejects.toMatchObject({ phase: "database" });

    expect(cleanupCompleted).toBe(true);
    const [survivor] = await db.select().from(songs).where(eq(songs.id, song.id));
    expect(survivor).toMatchObject({ status: "draft", featured: false });
    expect(survivor?.archivedAt).toBeInstanceOf(Date);
    await db.execute(sql`drop table song_delete_test_reference`);
  });

  it("archives linked songs and hides them from the admin list", async () => {
    const song = await createSong(db, actor, input("Archived Song"));
    await db.update(songs).set({ status: "published" }).where(eq(songs.id, song.id));
    const [album] = await db.insert(collections).values({ title: "Archive Album", slug: "archive-album" }).returning();
    if (!album) throw new Error("Could not create album fixture");
    await db.insert(collectionSongs).values({ collectionId: album.id, songId: song.id });

    const result = await archiveSong(db, actor, song.id);

    expect(result.ok).toBe(true);
    expect(await listAdminSongs(db)).not.toContainEqual(expect.objectContaining({ id: song.id }));
    expect(await getAdminSong(db, song.id)).toBeNull();
    const [archived] = await db.select().from(songs).where(eq(songs.id, song.id));
    expect(archived).toMatchObject({ status: "draft", featured: false });
    expect(archived?.archivedAt).toBeInstanceOf(Date);
    const [audit] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.target, song.id), eq(auditLog.action, "song.archive")));
    expect(audit?.actor).toBe(actor.email);
    await expect(setStatus(db, actor, song.id, "published")).rejects.toThrow("Archived songs cannot be changed");
    await expect(updateSong(db, actor, song.id, input("Archived Song"))).rejects.toThrow("Archived songs cannot be edited");
    await expect(queueProcessing(db, actor, song.id, "audio", "songs/source.wav")).rejects.toThrow(
      "Archived songs cannot be changed",
    );
    await expect(setRightsDocument(db, actor, song.id, "rights/document.pdf")).rejects.toThrow(
      "Archived songs cannot be changed",
    );
    await expect(retryFailedMasterJob(db, actor, song.id)).resolves.toEqual({ ok: false, reason: "not_found" });
  });
});
