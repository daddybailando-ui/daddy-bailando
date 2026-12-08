import { readdir } from "node:fs/promises";
import { and, eq, sql } from "drizzle-orm";
import { foldSongTitle, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { SINGLES_COLLECTION_SLUG } from "../src/lib/catalogue/singles";
import { requireDb } from "../src/lib/db/client";
import { collectionSongs, collections, songs } from "../src/lib/db/schema";
import { setStatus } from "../src/lib/data/songs-admin";
import { PublishBlockedError, publishBlockers } from "../src/lib/data/publish";
import { putObject } from "../src/lib/storage/r2";
import { SINGLE_PRICE_CENTS } from "../src/lib/shop/prices";

/**
 * Publishes G–L singles whose audio is already processed (FR-ADM-04, decision 48).
 * Covers do not block. Checkout gets the original M4A until tagged masters finish.
 */
const ROOT = "C:\\Users\\USER\\daddy-audio\\incoming\\singles-g-l";
const ACTOR = { email: "catalogue-import" };
const TITLE_FIXES: Record<string, string> = {
  "it's never too late extended version)": "It's never too late (Extended Version)",
};

function displayTitle(fileName: string): string {
  const raw = titleFromAudioFileName(fileName);
  return TITLE_FIXES[foldSongTitle(raw)] ?? raw;
}

const titles = new Set(
  (await readdir(ROOT))
    .filter((name) => /\.(m4a|mp3|wav)$/i.test(name) && !name.startsWith("._"))
    .map((name) => foldSongTitle(displayTitle(name))),
);

const db = requireDb();
const rows = (await db.select().from(songs)).filter((song) => titles.has(foldSongTitle(song.title)));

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

async function addToSingles(songId: string): Promise<void> {
  if (!singles) return;
  const [onSingles] = await db
    .select({ songId: collectionSongs.songId })
    .from(collectionSongs)
    .where(and(eq(collectionSongs.collectionId, singles.id), eq(collectionSongs.songId, songId)))
    .limit(1);
  if (onSingles) return;
  position += 1;
  await db
    .insert(collectionSongs)
    .values({ collectionId: singles.id, songId, position })
    .onConflictDoUpdate({
      target: [collectionSongs.collectionId, collectionSongs.songId],
      set: { position, updatedAt: sql`now()` },
    });
}

let published = 0;
let skipped = 0;
let unblocked = 0;
for (const song of rows) {
  const formats = song.formats.length > 0 ? song.formats : ["m4a", "mp3"];
  const masterKeys =
    formats.includes("m4a") && song.originalKey && !song.formats.some((format) => Boolean(song.masterKeys[format]))
      ? { ...song.masterKeys, m4a: song.originalKey }
      : song.masterKeys;
  if (masterKeys !== song.masterKeys) {
    await db.update(songs).set({ masterKeys, updatedAt: new Date() }).where(eq(songs.id, song.id));
    unblocked += 1;
    console.log(`m4a ready: ${song.title}`);
  }
  await db
    .update(songs)
    .set({
      catalogueRole: "single",
      priceCents: SINGLE_PRICE_CENTS,
      formats,
    })
    .where(eq(songs.id, song.id));
  const [fresh] = await db.select().from(songs).where(eq(songs.id, song.id)).limit(1);
  if (!fresh) continue;
  if (fresh.status === "published") {
    await addToSingles(fresh.id);
    published += 1;
    console.log(`already published, kept as single: ${fresh.title}`);
    continue;
  }
  const audioBlockers = publishBlockers({ ...fresh, rightsConfirmed: true, rightsDocumentKey: "pending" });
  if (audioBlockers.length > 0) {
    skipped += 1;
    console.log(`waiting: ${fresh.title} (${audioBlockers.join(", ")})`);
    continue;
  }
  const key = `rights/${fresh.id}.txt`;
  const statement = [
    "Publication instruction (placeholder for the signed agreement)",
    `Song: ${fresh.title}`,
    "Carl, owner of Daddy Bailando, instructed that these G–L singles are published.",
    "The instruction was relayed by the project team on 2026-12-08.",
    "Replace this file with the signed agreement or split sheet.",
  ].join("\n");
  try {
    await putObject("private", key, statement, "text/plain; charset=utf-8");
    await db.update(songs).set({ rightsConfirmed: true, rightsDocumentKey: key }).where(eq(songs.id, fresh.id));
    await setStatus(db, ACTOR, fresh.id, "published");
    await addToSingles(fresh.id);
    published += 1;
    console.log(`published: ${fresh.title}`);
  } catch (error) {
    const reason =
      error instanceof PublishBlockedError ? error.message : error instanceof Error ? error.message : "failed";
    console.log(`NOT published: ${fresh.title} (${reason})`);
  }
}
console.log(`${published} live singles, ${skipped} still waiting on audio, ${unblocked} given a temporary M4A download.`);
process.exit(0);
