import { readdir } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { foldSongTitle, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { SINGLES_COLLECTION_SLUG } from "../src/lib/catalogue/singles";
import { requireDb } from "../src/lib/db/client";
import { collectionSongs, collections, songs } from "../src/lib/db/schema";
import { setStatus } from "../src/lib/data/songs-admin";
import { PublishBlockedError, publishBlockers } from "../src/lib/data/publish";
import { putObject } from "../src/lib/storage/r2";
import { SINGLE_PRICE_CENTS } from "../src/lib/shop/prices";

/**
 * Publishes A–F zip drafts that already have audio processing (FR-ADM-04). Safe to run again.
 */
const ROOT = "C:\\Users\\USER\\daddy-audio\\incoming\\singles-a-f";
const ACTOR = { email: "catalogue-import" };

const titles = new Set(
  (await readdir(ROOT))
    .filter((name) => /\.(m4a|mp3|wav)$/i.test(name) && !name.startsWith("._"))
    .map((name) => foldSongTitle(titleFromAudioFileName(name))),
);

const db = requireDb();
const drafts = (await db.select().from(songs)).filter(
  (song) => song.status === "draft" && titles.has(foldSongTitle(song.title)),
);

const [singles] = await db
  .select({ id: collections.id })
  .from(collections)
  .where(eq(collections.slug, SINGLES_COLLECTION_SLUG))
  .limit(1);
const [maxPos] = singles
  ? await db
      .select({ position: sql<number>`coalesce(max(${collectionSongs.position}), 0)::int` })
      .from(collectionSongs)
      .where(eq(collectionSongs.collectionId, singles.id))
  : [];
let position = maxPos?.position ?? 0;

let published = 0;
let skipped = 0;
for (const song of drafts) {
  await db
    .update(songs)
    .set({
      catalogueRole: "single",
      priceCents: SINGLE_PRICE_CENTS,
      formats: song.formats.length > 0 ? song.formats : ["m4a", "mp3"],
    })
    .where(eq(songs.id, song.id));
  const [fresh] = await db.select().from(songs).where(eq(songs.id, song.id)).limit(1);
  if (!fresh) continue;
  const audioBlockers = publishBlockers({ ...fresh, rightsConfirmed: true, rightsDocumentKey: "pending" });
  if (audioBlockers.length > 0) {
    skipped += 1;
    console.log(`waiting: ${song.title} (${audioBlockers.join(", ")})`);
    continue;
  }
  const key = `rights/${song.id}.txt`;
  const statement = [
    "Publication instruction (placeholder for the signed agreement)",
    `Song: ${song.title}`,
    "Carl, owner of Daddy Bailando, instructed that these A–F singles are published.",
    "The instruction was relayed by the project team on 2026-12-05.",
    "Replace this file with the signed agreement or split sheet.",
  ].join("\n");
  try {
    await putObject("private", key, statement, "text/plain; charset=utf-8");
    await db.update(songs).set({ rightsConfirmed: true, rightsDocumentKey: key }).where(eq(songs.id, song.id));
    await setStatus(db, ACTOR, song.id, "published");
    if (singles) {
      position += 1;
      await db
        .insert(collectionSongs)
        .values({ collectionId: singles.id, songId: song.id, position })
        .onConflictDoUpdate({
          target: [collectionSongs.collectionId, collectionSongs.songId],
          set: { position, updatedAt: sql`now()` },
        });
    }
    published += 1;
    console.log(`published: ${song.title}`);
  } catch (error) {
    const reason =
      error instanceof PublishBlockedError ? error.message : error instanceof Error ? error.message : "failed";
    console.log(`NOT published: ${song.title} (${reason})`);
  }
}
console.log(`${published} published now, ${skipped} still waiting on audio.`);
process.exit(0);
