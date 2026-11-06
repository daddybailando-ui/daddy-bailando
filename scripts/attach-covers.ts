import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { isNull } from "drizzle-orm";
import { requireDb } from "../src/lib/db/client";
import { songs } from "../src/lib/db/schema";
import { queueProcessing } from "../src/lib/data/songs-admin";
import { putObject } from "../src/lib/storage/r2";

/**
 * Adds cover art to songs that were imported without it. A cover is matched to a song when its file
 * name (without the extension and without a leading track number) equals the song title.
 * Usage: tsx scripts/attach-covers.ts <folder with the images, searched in all sub-folders> [--dry]
 */
const folder = process.argv[2];
const dry = process.argv.includes("--dry");
if (!folder) {
  console.error("Give the folder that holds the cover images.");
  process.exit(1);
}

const IMAGE = /\.(jpe?g|png|webp)$/i;
const actor = { email: "catalogue-import" };

function normalise(value: string): string {
  return value
    .replace(/\.[^.]+$/, "")
    .replace(/^\d{1,2}\.\s+/, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith("._")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (IMAGE.test(entry.name)) out.push(full);
  }
  return out;
}

const db = requireDb();
const images = await walk(folder);
const without = await db.select().from(songs).where(isNull(songs.coverKey));
const byTitle = new Map(without.map((song) => [normalise(song.title), song]));
console.log(`${images.length} images found, ${without.length} songs have no cover.`);

let queued = 0;
const unmatched: string[] = [];
const used = new Set<string>();
for (const image of images) {
  const song = byTitle.get(normalise(path.basename(image)));
  if (!song || used.has(song.id)) {
    unmatched.push(path.basename(image));
    continue;
  }
  used.add(song.id);
  if (dry) {
    console.log(`would use ${path.basename(image)} for "${song.title}"`);
    continue;
  }
  const ext = path.extname(image).toLowerCase();
  const key = `imports/catalogue-1/cover-${song.id}${ext}`;
  const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  await putObject("private", key, await readFile(image), type);
  await queueProcessing(db, actor, song.id, "cover", key);
  queued += 1;
  console.log(`cover queued: ${song.title}`);
}
const stillMissing = without.filter((song) => !used.has(song.id)).map((song) => song.title);
console.log(`${dry ? "Check only. " : ""}${queued} covers queued.`);
if (unmatched.length > 0) console.log(`Images with no matching song (${unmatched.length}): ${unmatched.join("; ")}`);
if (stillMissing.length > 0) console.log(`Songs still without a cover (${stillMissing.length}): ${stillMissing.join("; ")}`);
process.exit(0);
