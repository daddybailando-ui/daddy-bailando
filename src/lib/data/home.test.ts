import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { playEvents, songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { featuredSongDb, latestSongsDb, popularSongsDb } from "./home";

const DAY = 86_400_000;

describe("home data in the database (FR-HOME-05 to FR-HOME-09)", () => {
  let db: Db;
  const ids = new Map<string, string>();

  beforeAll(async () => {
    db = await createTestDb();
    const base = { rightsHolder: "Daddy Bailando", lengthSeconds: 200, status: "published" as const, style: "Reggae" };
    const rows = [
      { slug: "old-one", catalogueId: "DB-001", title: "Old One", releaseAt: new Date(Date.now() - 90 * DAY) },
      { slug: "middle", catalogueId: "DB-002", title: "Middle", releaseAt: new Date(Date.now() - 30 * DAY) },
      { slug: "newest", catalogueId: "DB-003", title: "Newest", releaseAt: new Date(Date.now() - 2 * DAY) },
      { slug: "coming", catalogueId: "DB-004", title: "Coming", releaseAt: new Date(Date.now() + 20 * DAY) },
      { slug: "draft", catalogueId: "DB-005", title: "Draft", status: "draft" as const },
      { slug: "newest-extended", catalogueId: "DB-006", title: "Newest Extended", releaseAt: new Date(Date.now() - DAY) },
    ];
    const inserted = await db
      .insert(songs)
      .values(rows.map((row) => ({ ...base, ...row })))
      .returning({ id: songs.id, slug: songs.slug });
    for (const row of inserted) ids.set(row.slug, row.id);
    await db
      .update(songs)
      .set({ parentSongId: ids.get("newest") ?? null })
      .where(eq(songs.slug, "newest-extended"));
  }, 60_000);

  it("features the newest released song when none is chosen (FR-HOME-06)", async () => {
    expect((await featuredSongDb(db))?.slug).toBe("newest");
  });

  it("features the song chosen in admin, even when older", async () => {
    await db.update(songs).set({ featured: true }).where(eq(songs.slug, "old-one"));
    expect((await featuredSongDb(db))?.slug).toBe("old-one");
    await db.update(songs).set({ featured: false }).where(eq(songs.slug, "old-one"));
  });

  it("never features an upcoming or unpublished song", async () => {
    await db.update(songs).set({ featured: true }).where(eq(songs.slug, "coming"));
    expect((await featuredSongDb(db))?.slug).toBe("newest");
    await db.update(songs).set({ featured: true }).where(eq(songs.slug, "draft"));
    expect((await featuredSongDb(db))?.slug).toBe("newest");
    await db.update(songs).set({ featured: false });
  });

  it("lists the newest released songs first, without versions, drafts or upcoming songs (FR-HOME-08)", async () => {
    const latest = await latestSongsDb(db, 6);
    expect(latest.map((song) => song.slug)).toEqual(["newest", "middle", "old-one"]);
  });

  it("keeps album tracks out of the singles list (FR-HOME-08)", async () => {
    await db.update(songs).set({ catalogueRole: "album_track" }).where(eq(songs.slug, "old-one"));
    const latest = await latestSongsDb(db, 6, true);
    expect(latest.map((song) => song.slug)).toEqual(["newest", "middle"]);
    await db.update(songs).set({ catalogueRole: "single" }).where(eq(songs.slug, "old-one"));
  });

  it("limits the latest list to the count asked for", async () => {
    expect(await latestSongsDb(db, 2)).toHaveLength(2);
  });

  it("hides popular songs until 20 songs have plays in the last 30 days (FR-HOME-09)", async () => {
    await db.insert(playEvents).values([
      { songId: ids.get("old-one") ?? "", sessionId: "s1", seconds: 40 },
      { songId: ids.get("old-one") ?? "", sessionId: "s2", seconds: 40 },
      { songId: ids.get("middle") ?? "", sessionId: "s3", seconds: 40 },
    ]);
    expect(await popularSongsDb(db)).toEqual([]);
  });

  it("ranks popular songs by plays of the last 30 days once enough songs have plays", async () => {
    const extra = await db
      .insert(songs)
      .values(
        Array.from({ length: 20 }, (_, i) => ({
          slug: `bulk-${i}`,
          catalogueId: `DB-1${String(i).padStart(2, "0")}`,
          title: `Bulk ${i}`,
          style: "Disco",
          rightsHolder: "Daddy Bailando",
          lengthSeconds: 180,
          status: "published" as const,
          releaseAt: new Date(Date.now() - 5 * DAY),
        })),
      )
      .returning({ id: songs.id });
    await db.insert(playEvents).values(extra.map((row) => ({ songId: row.id, sessionId: "bulk", seconds: 35 })));
    await db.insert(playEvents).values([
      { songId: ids.get("middle") ?? "", sessionId: "s4", seconds: 40 },
      { songId: ids.get("old-one") ?? "", sessionId: "s5", seconds: 40 },
    ]);
    // Plays older than 30 days do not count.
    await db.insert(playEvents).values(
      Array.from({ length: 10 }, (_, i) => ({
        songId: ids.get("newest") ?? "",
        sessionId: `old-${i}`,
        seconds: 35,
        createdAt: new Date(Date.now() - 60 * DAY),
      })),
    );

    const popular = await popularSongsDb(db, 6);
    expect(popular).toHaveLength(6);
    expect(popular[0]?.slug).toBe("old-one");
    expect(popular[1]?.slug).toBe("middle");
    expect(popular.map((song) => song.slug)).not.toContain("newest");
  });
});
