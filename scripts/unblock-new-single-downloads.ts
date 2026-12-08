import { readdir } from "node:fs/promises";
import { and, eq, inArray, lt } from "drizzle-orm";
import { foldSongTitle, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, songs } from "../src/lib/db/schema";

/**
 * New singles were published before download masters existed, so checkout returned not_for_sale
 * (FR-SHOP-03, FR-SHOP-15). Attach the original as the M4A download until tagged masters finish.
 */
const ROOT = "C:\\Users\\USER\\daddy-audio\\incoming\\singles-a-f";
const titles = new Set(
  (await readdir(ROOT))
    .filter((name) => /\.(m4a|mp3|wav)$/i.test(name) && !name.startsWith("._"))
    .map((name) => foldSongTitle(titleFromAudioFileName(name))),
);

const db = requireDb();
const rows = (await db.select().from(songs)).filter((song) => titles.has(foldSongTitle(song.title)));

let unblocked = 0;
for (const song of rows) {
  if (!song.originalKey) continue;
  if (song.formats.some((format) => Boolean(song.masterKeys[format]))) continue;
  if (!song.formats.includes("m4a")) continue;
  await db
    .update(songs)
    .set({ masterKeys: { ...song.masterKeys, m4a: song.originalKey }, updatedAt: new Date() })
    .where(eq(songs.id, song.id));
  unblocked += 1;
  console.log(`m4a ready: ${song.title}`);
}

const stuckSince = new Date(Date.now() - 8 * 60 * 1000);
const stuck = await db
  .select({ id: audioJobs.id, songId: audioJobs.songId, kind: audioJobs.kind })
  .from(audioJobs)
  .where(and(eq(audioJobs.status, "running"), lt(audioJobs.startedAt, stuckSince)));
if (stuck.length > 0) {
  await db
    .update(audioJobs)
    .set({ status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
    .where(inArray(audioJobs.id, stuck.map((job) => job.id)));
  console.log(`re-queued ${stuck.length} stuck running jobs`);
}

const failed = await db
  .select({ id: audioJobs.id })
  .from(audioJobs)
  .where(eq(audioJobs.status, "failed"));
if (failed.length > 0) {
  await db
    .update(audioJobs)
    .set({ status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
    .where(inArray(audioJobs.id, failed.map((job) => job.id)));
  console.log(`re-queued ${failed.length} failed jobs`);
}

console.log(`unblocked ${unblocked} singles for M4A checkout`);
process.exit(0);
