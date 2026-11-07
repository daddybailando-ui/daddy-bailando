import { readdir } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { foldSongTitle, genreFromAudioTag, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { requireDb } from "../src/lib/db/client";
import { songs } from "../src/lib/db/schema";
import { readAudioGenreTag } from "./audio-tags";

/**
 * Sets each song's style from the genre tag in its audio file (FR-LIB-06, FR-SONG).
 * A title is used only when it matches the stored title aside from capital letters.
 * A file with no genre tag, or two files for one title with different genres, is reported and left unchanged.
 * Usage: tsx --env-file=.env.local scripts/apply-audio-genres.ts [audio folder]
 */
const AUDIO = /\.(m4a|mp3|wav|flac|aac|ogg)$/i;
const root =
  process.argv[2] ??
  "C:\\Users\\USER\\daddy-audio\\Daddy Bailando\\Daddy Bailando Streaming Portal\\Daddy Bailando Streaming Portal";

async function audioFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith("._")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await audioFiles(full)));
    else if (AUDIO.test(entry.name)) found.push(full);
  }
  return found;
}

function addGenre(map: Map<string, { genre: string; files: string[] }>, title: string, genre: string, file: string): void {
  const key = foldSongTitle(title);
  const current = map.get(key);
  if (!current) map.set(key, { genre, files: [file] });
  else {
    current.files.push(file);
    if (current.genre !== genre) current.genre = "";
  }
}

const db = requireDb();
const files = await audioFiles(root);
const byTitle = new Map<string, { genre: string; files: string[] }>();
const byFolder = new Map<string, { genre: string; files: string[] }>();
const filesWithoutGenre: string[] = [];

for (const file of files) {
  const genre = genreFromAudioTag(await readAudioGenreTag(file));
  if (!genre) {
    filesWithoutGenre.push(file);
    continue;
  }
  addGenre(byTitle, titleFromAudioFileName(path.basename(file)), genre, file);
  // A single keeps the folder name as its title, even when the file inside has a shorter name.
  addGenre(byFolder, path.basename(path.dirname(file)), genre, file);
}

const rows = await db.select({ id: songs.id, title: songs.title, style: songs.style }).from(songs);
const conflicts: string[] = [];
const unmatchedSongs: string[] = [];
const updated: string[] = [];

for (const row of rows) {
  const fileMatch = byTitle.get(foldSongTitle(row.title));
  const folderMatch = byFolder.get(foldSongTitle(row.title));
  // The folder name is used only when it is the sole audio file in that folder.
  const match = fileMatch ?? (folderMatch && folderMatch.files.length === 1 ? folderMatch : undefined);
  if (!match) {
    unmatchedSongs.push(row.title);
    continue;
  }
  if (!match.genre) {
    conflicts.push(row.title);
    continue;
  }
  if (row.style === match.genre) {
    updated.push(`${row.title} = ${match.genre} (already set)`);
    continue;
  }
  await db.update(songs).set({ style: match.genre }).where(eq(songs.id, row.id));
  updated.push(`${row.title} = ${match.genre}`);
}

const used = new Set(rows.map((row) => foldSongTitle(row.title)));
const unmatchedFiles = [...byTitle.entries()]
  .filter(([title]) => !used.has(title))
  .flatMap(([, value]) => value.files)
  .filter((file) => !used.has(foldSongTitle(path.basename(path.dirname(file)))));

console.log(`Updated ${updated.length} songs.`);
for (const line of updated.sort((a, b) => a.localeCompare(b))) console.log(`  ${line}`);
if (conflicts.length) {
  console.log("Left unchanged, two genre tags for one title:");
  for (const title of conflicts) console.log(`  ${title}`);
}
if (unmatchedSongs.length) {
  console.log("Left unchanged, no audio file with that title:");
  for (const title of unmatchedSongs) console.log(`  ${title}`);
}
if (filesWithoutGenre.length) {
  console.log("Audio files with no genre tag:");
  for (const file of filesWithoutGenre) console.log(`  ${file}`);
}
if (unmatchedFiles.length) {
  console.log("Audio files with no song of that title:");
  for (const file of unmatchedFiles) console.log(`  ${file}`);
}

process.exit(conflicts.length > 0 ? 1 : 0);
