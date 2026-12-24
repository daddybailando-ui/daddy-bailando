import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { songInputSchema } from "@/lib/validation/song";
import {
  collectionOmitsSongCount,
  createCollection,
  deleteCollection,
  getAdminCollection,
  getCollectionDb,
  listAdminCollections,
  updateCollection,
} from "./collections";
import { archiveSong, createSong } from "./songs-admin";

const actor = { email: "carl@example.com" };

async function makeSong(db: Db, title: string, published: boolean, coverKey: string | null) {
  const song = await createSong(db, actor, songInputSchema.parse({ title, style: "Reggae" }));
  await db
    .update(songs)
    .set({ status: published ? "published" : "draft", coverKey })
    .where(eq(songs.id, song.id));
  return song;
}

describe("collections (FR-ADM-07)", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);

  it("keeps the order set in the admin and shows only published songs on the public page", async () => {
    const a = await makeSong(db, "Alpha", true, null);
    const b = await makeSong(db, "Bravo", true, "covers/bravo");
    const c = await makeSong(db, "Charlie", false, null);
    const created = await createCollection(db, actor, { title: "Caribbean Sunrise" });
    expect(created.slug).toBe("caribbean-sunrise");

    await updateCollection(db, actor, created.id, {
      title: "Caribbean Sunrise",
      description: "Eighteen songs.",
      songIds: [b.id, c.id, a.id],
      coverSongId: null,
    });

    const admin = await getAdminCollection(db, created.id);
    expect(admin?.songs.map((song) => song.title)).toEqual(["Bravo", "Charlie", "Alpha"]);

    const page = await getCollectionDb(db, "caribbean-sunrise");
    expect(page?.songs.map((song) => song.title)).toEqual(["Bravo", "Alpha"]);
    expect(page?.coverKey).toBeNull();
    expect(collectionOmitsSongCount("Caribbean Sunrise Hits 1")).toBe(true);

    const rows = await listAdminCollections(db);
    expect(rows.find((row) => row.id === created.id)).toMatchObject({ songCount: 3, publishedCount: 2 });
  });

  it("takes the cover from a song in the collection, never from the request", async () => {
    const song = await makeSong(db, "Delta", true, "covers/11111111-1111-4111-8111-111111111111");
    const outsider = await makeSong(db, "Echo", true, "covers/echo");
    const created = await createCollection(db, actor, { title: "Cover Rules" });

    await expect(
      updateCollection(db, actor, created.id, {
        title: "Cover Rules",
        songIds: [song.id],
        coverSongId: outsider.id,
      }),
    ).rejects.toThrow(/cover song/i);

    await updateCollection(db, actor, created.id, {
      title: "Cover Rules",
      songIds: [song.id],
      coverSongId: song.id,
    });
    expect((await getCollectionDb(db, "cover-rules"))?.coverKey).toBe("covers/11111111-1111-4111-8111-111111111111");
  });

  it("allows mixed ready masters but disables album purchase when any track has no master", async () => {
    const wav = await makeSong(db, "WAV Track", true, null);
    const mp3 = await makeSong(db, "MP3 Track", true, null);
    const missing = await makeSong(db, "Track Without Master", true, null);
    await db
      .update(songs)
      .set({ formats: ["wav"], masterKeys: { wav: "masters/wav.wav" } })
      .where(eq(songs.id, wav.id));
    await db
      .update(songs)
      .set({ formats: ["mp3"], masterKeys: { mp3: "masters/mp3.mp3" } })
      .where(eq(songs.id, mp3.id));
    await db
      .update(songs)
      .set({ formats: ["wav", "m4a", "mp3"], masterKeys: {} })
      .where(eq(songs.id, missing.id));

    const album = await createCollection(db, actor, { title: "Mixed Masters" });
    await updateCollection(db, actor, album.id, {
      title: album.title,
      songIds: [wav.id, mp3.id],
      coverSongId: null,
    });
    expect((await getCollectionDb(db, album.slug))?.albumPurchaseAvailable).toBe(true);

    await updateCollection(db, actor, album.id, {
      title: album.title,
      songIds: [wav.id, missing.id],
      coverSongId: null,
    });
    expect((await getCollectionDb(db, album.slug))?.albumPurchaseAvailable).toBe(false);
  });

  it("rejects unknown songs, makes unique addresses and deletes without touching songs", async () => {
    const first = await createCollection(db, actor, { title: "Same Name" });
    const second = await createCollection(db, actor, { title: "Same Name" });
    expect(second.slug).not.toBe(first.slug);

    await expect(
      updateCollection(db, actor, first.id, {
        title: "Same Name",
        songIds: ["00000000-0000-4000-8000-000000000000"],
        coverSongId: null,
      }),
    ).rejects.toThrow(/unknown song/i);

    const song = await makeSong(db, "Foxtrot", true, null);
    await updateCollection(db, actor, first.id, { title: "Same Name", songIds: [song.id], coverSongId: null });
    expect(await deleteCollection(db, actor, first.id)).toBe(first.slug);
    expect(await getAdminCollection(db, first.id)).toBeNull();
    const [still] = await db.select().from(songs).where(eq(songs.id, song.id));
    expect(still?.title).toBe("Foxtrot");
  });

  it("does not add archived songs to a collection", async () => {
    const song = await makeSong(db, "Archived Collection Track", true, null);
    const collection = await createCollection(db, actor, { title: "Archived Track Collection" });
    await archiveSong(db, actor, song.id);

    await expect(
      updateCollection(db, actor, collection.id, {
        title: collection.title,
        songIds: [song.id],
        coverSongId: null,
      }),
    ).rejects.toThrow("Archived songs cannot be added to a collection");
    expect((await getAdminCollection(db, collection.id))?.songs).toHaveLength(0);
  });
});
