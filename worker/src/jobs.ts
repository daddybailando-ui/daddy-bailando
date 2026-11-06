import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Sql } from "postgres";
import sharp from "sharp";
import { computePeaks, makeMaster, makePreview, makeStreamCopy, measureLoudness, probeDuration } from "./ffmpeg.js";
import { downloadTo, uploadBytes, uploadFile } from "./storage.js";

export type Job = { id: string; song_id: string; kind: string; payload: string | null };

type SongRecord = {
  id: string;
  slug: string;
  title: string;
  isrc: string | null;
  formats: string[];
  original_key: string | null;
  cover_key: string | null;
};

const COVER_WIDTHS = [320, 640, 960] as const;
/** Smallest accepted cover. Carl's artwork is 1254 px, so the PRD's 1400 px is relaxed (decision 51). */
const MIN_COVER = 1000;
/** Size of the private JPEG that is embedded into download files. */
const EMBED_COVER = 1400;
const ARTIST = "Daddy Bailando";
/** The `--bg` design token (#0E0E12); the worker has no access to the stylesheet. */
const SHARE_CARD_BACKGROUND = "#0e0e12";

async function withTempDir<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(tmpdir(), "db-worker-"));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function loadSong(sql: Sql, id: string): Promise<SongRecord> {
  const [song] = await sql<SongRecord[]>`
    select id, slug, title, isrc, formats, original_key, cover_key from songs where id = ${id}`;
  if (!song) throw new Error("Song not found");
  return song;
}

async function previewSeconds(sql: Sql): Promise<number> {
  const [row] = await sql<Array<{ value: unknown }>>`select value from settings where key = 'preview_seconds'`;
  const value = Number(row?.value);
  return Number.isFinite(value) && value >= 5 ? value : 30;
}

/** Preview, streaming copy, waveform peaks, length and loudness (FR-ADM-03). */
export async function processAudio(sql: Sql, job: Job): Promise<void> {
  const song = await loadSong(sql, job.song_id);
  const sourceKey = job.payload ?? song.original_key;
  if (!sourceKey) throw new Error("No original file for this song");

  await withTempDir(async (dir) => {
    const original = path.join(dir, "original");
    await downloadTo("private", sourceKey, original);
    const duration = await probeDuration(original);
    const loudness = await measureLoudness(original);

    const stream = path.join(dir, "stream.m4a");
    const preview = path.join(dir, "preview.m4a");
    await makeStreamCopy(original, stream, loudness);
    await makePreview(original, preview, duration, await previewSeconds(sql), loudness);
    const peaks = await computePeaks(original, duration);

    const streamKey = `songs/${song.id}/stream.m4a`;
    const previewKey = `songs/${song.id}/preview.m4a`;
    const peaksKey = `songs/${song.id}/peaks.json`;
    await uploadFile("private", streamKey, stream, "audio/mp4");
    await uploadFile("private", previewKey, preview, "audio/mp4");
    await uploadBytes("private", peaksKey, JSON.stringify({ version: 1, length: peaks.length, peaks }), "application/json");

    await sql`
      update songs set original_key = ${sourceKey}, length_seconds = ${Math.round(duration)},
        stream_key = ${streamKey}, preview_key = ${previewKey}, peaks_key = ${peaksKey},
        loudness_lufs = ${loudness.inputI}, updated_at = now()
      where id = ${song.id}`;
  });
  await queueMastersIfReady(sql, song.id);
}

/** Covers: square, at least 1000 px (decision 51), served at 320, 640 and 960 px in AVIF and WebP (DS-06). */
export async function processCover(sql: Sql, job: Job): Promise<void> {
  const song = await loadSong(sql, job.song_id);
  if (!job.payload) throw new Error("No cover file for this job");

  await withTempDir(async (dir) => {
    const source = path.join(dir, "cover-source");
    await downloadTo("private", job.payload ?? "", source);
    const image = sharp(source, { failOn: "error" });
    const meta = await image.metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (Math.abs(width - height) > Math.max(2, width * 0.01)) {
      throw new Error(`Cover must be square (this one is ${width} by ${height})`);
    }
    if (width < MIN_COVER) throw new Error(`Cover must be at least ${MIN_COVER} px (this one is ${width})`);

    const base = `covers/${song.id}`;
    for (const size of COVER_WIDTHS) {
      const resized = sharp(source).resize(size, size, { fit: "cover" });
      await uploadBytes("public", `${base}-${size}.avif`, await resized.clone().avif({ quality: 55 }).toBuffer(), "image/avif", "public, max-age=86400");
      await uploadBytes("public", `${base}-${size}.webp`, await resized.clone().webp({ quality: 80 }).toBuffer(), "image/webp", "public, max-age=86400");
    }
    // Share card, 1200 by 630 (FR-SONG-12): the cover centred on the page background colour (--bg).
    const card = await sharp(source).resize(630, 630, { fit: "cover" }).toBuffer();
    const og = await sharp({ create: { width: 1200, height: 630, channels: 3, background: SHARE_CARD_BACKGROUND } })
      .composite([{ input: card, left: 285, top: 0 }])
      .jpeg({ quality: 85 })
      .toBuffer();
    await uploadBytes("public", `${base}-og.jpg`, og, "image/jpeg", "public, max-age=86400");
    // JPEG kept private: it is embedded into the download files.
    const jpeg = await sharp(source).resize(EMBED_COVER, EMBED_COVER, { fit: "cover" }).jpeg({ quality: 90 }).toBuffer();
    await uploadBytes("private", `covers-private/${song.id}.jpg`, jpeg, "image/jpeg");
    await sql`update songs set cover_key = ${base}, updated_at = now() where id = ${song.id}`;
  });
  await queueMastersIfReady(sql, song.id);
}

/** Download masters per format with title, artist, ISRC and cover embedded (FR-SHOP-15). */
export async function processMasters(sql: Sql, job: Job): Promise<void> {
  const song = await loadSong(sql, job.song_id);
  if (!song.original_key) throw new Error("No original file for this song");

  await withTempDir(async (dir) => {
    const original = path.join(dir, "original");
    await downloadTo("private", song.original_key ?? "", original);
    const coverPath = path.join(dir, "cover.jpg");
    let hasCover = false;
    try {
      await downloadTo("private", `covers-private/${song.id}.jpg`, coverPath);
      hasCover = true;
    } catch {
      await writeFile(coverPath, "");
    }

    const keys: Record<string, string> = {};
    for (const format of song.formats) {
      if (format !== "m4a" && format !== "mp3" && format !== "wav") continue;
      const output = path.join(dir, `master.${format}`);
      await makeMaster(original, output, format, { title: song.title, artist: ARTIST, isrc: song.isrc, album: null }, hasCover ? coverPath : null);
      const key = `masters/${song.id}/${song.slug}.${format}`;
      const type = format === "mp3" ? "audio/mpeg" : format === "wav" ? "audio/wav" : "audio/mp4";
      await uploadFile("private", key, output, type);
      keys[format] = key;
    }
    await sql`update songs set master_keys = ${sql.json(keys)}, updated_at = now() where id = ${song.id}`;
  });
}

/**
 * Masters need the original; the cover is embedded when there is one. Songs without a cover
 * (decision 48) get masters without artwork once no cover job is waiting for them.
 */
export async function queueMastersIfReady(sql: Sql, songId: string): Promise<void> {
  const [song] = await sql<Array<{ original_key: string | null; cover_key: string | null }>>`
    select original_key, cover_key from songs where id = ${songId}`;
  if (!song?.original_key) return;
  if (!song.cover_key) {
    const [pending] = await sql`select 1 from audio_jobs where song_id = ${songId} and kind = 'cover' and status in ('queued','running') limit 1`;
    if (pending) return;
  }
  const [open] = await sql`select 1 from audio_jobs where song_id = ${songId} and kind = 'masters' and status in ('queued','running') limit 1`;
  if (open) return;
  await sql`insert into audio_jobs (song_id, kind, status) values (${songId}, 'masters', 'queued')`;
}
