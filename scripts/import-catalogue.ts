import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { requireDb } from "../src/lib/db/client";
import { collectionSongs, collections, songs } from "../src/lib/db/schema";
import { IMPORT_COLUMNS, runImport, type ImportFile } from "../src/lib/import/bulk-import";
import { putObject } from "../src/lib/storage/r2";
import { genreFromAudioTag } from "../src/lib/catalogue/audio-genre";
import { slugify } from "../src/lib/data/slug";
import { readAudioGenreTag } from "./audio-tags";
import { SINGLE_PRICE_CENTS } from "../src/lib/shop/prices";

/**
 * First catalogue load (decision 49): reads the folder Carl shared, builds the CSV for the same
 * importer the admin page uses, uploads the files to the private bucket and queues the audio worker.
 * Usage: tsx scripts/import-catalogue.ts <folder> [--dry]
 * Songs already in the database (same title) are skipped, so the script can be run again safely.
 */
const folder = process.argv[2];
const dry = process.argv.includes("--dry");
if (!folder) {
  console.error("Give the folder that holds one sub-folder per song or album.");
  process.exit(1);
}

const BATCH = "catalogue-1";
const STYLE_WHEN_UNTAGGED = "Tropical Pop"; // only when the file itself has no genre tag
const PRICE = (SINGLE_PRICE_CENTS / 100).toFixed(2);
const AUDIO = /\.(m4a|mp3|wav|flac|aac|ogg)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;
const ALBUMS = new Set(["Bailando 27 - Daddy Bailando (2026)", "Caribbean Sunrise (18 Sunrise Hits 2026)"]);

type Entry = { title: string; sourceAudio: string; sourceCover: string | null; fileName: string; collection: string | null; order: number };

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function trackTitle(fileName: string): { title: string; order: number } {
  const base = fileName.replace(/\.[^.]+$/, "");
  const match = /^(\d{1,2})\.\s+(.*)$/.exec(base);
  return match ? { title: (match[2] ?? "").trim(), order: Number(match[1]) } : { title: base.trim(), order: 0 };
}

async function findRoot(start: string): Promise<string> {
  // The zip nests the same folder name several times; go down until song folders appear.
  let current = start;
  for (let depth = 0; depth < 6; depth += 1) {
    const children = (await readdir(current, { withFileTypes: true })).filter((d) => d.isDirectory());
    const hasAudioHere = (await readdir(current)).some((n) => AUDIO.test(n) && !n.startsWith("._"));
    if (hasAudioHere || children.length !== 1) return current;
    current = path.join(current, children[0]?.name ?? "");
  }
  return current;
}

async function collect(root: string): Promise<Entry[]> {
  const entries: Entry[] = [];
  const dirs = (await readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory());
  let counter = 0;
  for (const dir of dirs.sort((a, b) => a.name.localeCompare(b.name))) {
    const files = (await readdir(path.join(root, dir.name))).filter((n) => !n.startsWith("._"));
    const audio = files.filter((n) => AUDIO.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const cover = files.find((n) => IMAGE.test(n)) ?? null;
    const isAlbum = ALBUMS.has(dir.name) || audio.length > 1;
    for (const file of audio) {
      counter += 1;
      const { title, order } = isAlbum ? trackTitle(file) : { title: dir.name, order: 0 };
      const ext = path.extname(file).toLowerCase();
      entries.push({
        title,
        sourceAudio: path.join(root, dir.name, file),
        sourceCover: !isAlbum && cover ? path.join(root, dir.name, cover) : null,
        fileName: `${String(counter).padStart(3, "0")}-${slugify(title).slice(0, 60)}${ext}`,
        collection: isAlbum ? dir.name : null,
        order,
      });
    }
  }
  return entries;
}

const db = requireDb();
const root = await findRoot(folder);
const all = await collect(root);

// The first connection sometimes times out on a weak network; try again a few times.
async function firstQuery(): Promise<Array<{ title: string }>> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.select({ title: songs.title }).from(songs);
    } catch (error) {
      if (attempt >= 5) throw error;
      console.log(`database not reachable yet (try ${attempt}), retrying`);
    }
  }
}
const existing = new Set((await firstQuery()).map((s) => s.title.toLowerCase()));
const entries = all.filter((e) => !existing.has(e.title.toLowerCase()));
console.log(`Found ${all.length} songs, ${all.length - entries.length} already loaded, ${entries.length} to import.`);

const files: ImportFile[] = [];
const upload = async (entry: Entry): Promise<void> => {
  const audioKey = `imports/${BATCH}/${entry.fileName}`;
  files.push({ name: entry.fileName, key: audioKey });
  let coverKey: string | null = null;
  if (entry.sourceCover) {
    const ext = path.extname(entry.sourceCover).toLowerCase();
    const coverName = entry.fileName.replace(/\.[^.]+$/, ext);
    coverKey = `imports/${BATCH}/${coverName}`;
    files.push({ name: coverName, key: coverKey });
  }
  if (dry) return;
  const type = (file: string) => (/\.png$/i.test(file) ? "image/png" : /\.jpe?g$/i.test(file) ? "image/jpeg" : /\.mp3$/i.test(file) ? "audio/mpeg" : "audio/mp4");
  await putObject("private", audioKey, await readFile(entry.sourceAudio), type(entry.sourceAudio));
  if (entry.sourceCover && coverKey) {
    await putObject("private", coverKey, await readFile(entry.sourceCover), type(entry.sourceCover));
  }
  console.log(`uploaded ${entry.fileName}`);
};

// Four uploads at a time keeps memory low and the connection busy.
for (let i = 0; i < entries.length; i += 4) {
  await Promise.all(entries.slice(i, i + 4).map(upload));
}

const rows = await Promise.all(entries.map(async (e) => {
  const tagged = genreFromAudioTag(await readAudioGenreTag(e.sourceAudio));
  const cells: Record<(typeof IMPORT_COLUMNS)[number], string> = {
    file_name: e.fileName,
    title: e.title,
    style: tagged ?? STYLE_WHEN_UNTAGGED,
    mood: "",
    language: "en",
    release_date: "",
    lyrics: "",
    music_credit: "",
    lyrics_credit: "",
    isrc: "",
    price: PRICE,
    formats: "m4a|mp3",
    version_label: "",
    parent_title: "",
  };
  if (!tagged) console.log(`no genre tag, leaving Tropical Pop: ${e.title}`);
  return IMPORT_COLUMNS.map((c) => csvCell(cells[c])).join(",");
}));
const csv = [IMPORT_COLUMNS.join(","), ...rows].join("\n");

const report = await runImport(db, { email: "catalogue-import" }, csv, files, { dryRun: dry });
console.log(`${dry ? "Check only: " : ""}${report.created} ok, ${report.failed} failed.`);
for (const row of report.rows.filter((r) => !r.ok)) console.log(`  row ${row.row} ${row.title}: ${row.errors.join("; ")}`);

if (!dry) {
  // Albums become collections, in track order (FR-ADM-07).
  const byTitle = new Map(report.rows.filter((r) => r.ok && r.songId).map((r) => [r.title, r.songId as string]));
  for (const name of new Set(entries.map((e) => e.collection).filter((c): c is string => Boolean(c)))) {
    const slug = slugify(name);
    const [found] = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, slug)).limit(1);
    const collectionId =
      found?.id ?? (await db.insert(collections).values({ title: name, slug }).returning({ id: collections.id }))[0]?.id;
    if (!collectionId) continue;
    const tracks = entries.filter((e) => e.collection === name).sort((a, b) => a.order - b.order);
    let position = 0;
    for (const track of tracks) {
      const songId = byTitle.get(track.title);
      if (!songId) continue;
      position += 1;
      await db
        .insert(collectionSongs)
        .values({ collectionId, songId, position })
        .onConflictDoUpdate({ target: [collectionSongs.collectionId, collectionSongs.songId], set: { position, updatedAt: sql`now()` } });
    }
    console.log(`collection "${name}": ${position} songs`);
  }
}
process.exit(0);
