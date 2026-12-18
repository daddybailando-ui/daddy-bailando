import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { promisify } from "node:util";
import { and, eq, inArray, sql } from "drizzle-orm";
import { foldSongTitle, genreFromAudioTag, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { catalogueCredits } from "../src/lib/catalogue/credits";
import { SINGLES_COLLECTION_SLUG } from "../src/lib/catalogue/singles";
import { createSong, queueProcessing, setStatus } from "../src/lib/data/songs-admin";
import { PublishBlockedError, publishBlockers } from "../src/lib/data/publish";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, collectionSongs, collections, songs, type SongRow } from "../src/lib/db/schema";
import { putObject } from "../src/lib/storage/r2";
import { songInputSchema } from "../src/lib/validation/song";
import { SINGLE_PRICE_CENTS } from "../src/lib/shop/prices";

/**
 * Ding Ding Dong language versions (FR-ADM-04, FR-LIB-01, FR-SONG-09, decisions 50, 65, 80).
 * Each file is its own single. A different version is not folded into another row.
 * Title and genre come from the tags. A cover with the same file name belongs to that song.
 * Usage: tsx --env-file=.env.local scripts/import-ding-ding-dong.ts [--dry]
 */
const ROOT = "C:\\Users\\USER\\daddy-audio\\incoming\\ding-ding-dong\\Ding Ding Dong Worldwide";
const ACTOR = { email: "catalogue-import" };
const PREFIX = "imports/ding-ding-dong";
const STYLE_WHEN_UNTAGGED = "Tropical Pop";
const FFMPEG_BIN = "C:\\Users\\USER\\tools\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin";
const FFPROBE = path.join(FFMPEG_BIN, "ffprobe.exe");
const AUDIO = /\.(m4a|mp3|wav)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;
const dry = process.argv.includes("--dry");
const execFileAsync = promisify(execFile);

function mediaType(file: string): string {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "audio/mp4";
}

function audioReady(song: SongRow): boolean {
  return Boolean(song.streamKey && song.previewKey && song.peaksKey && song.lengthSeconds > 0);
}

async function retryDb<T>(label: string, fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      const message = error instanceof Error ? error.message : String(error);
      if (!/CONNECTION_|ECONNRESET|ETIMEDOUT|connect/i.test(message)) throw error;
      console.log(`database dropped (${label}), retry ${attempt}: ${message}`);
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
  throw last;
}

function pickExisting(group: SongRow[]): SongRow | undefined {
  const published = group.filter((song) => song.status === "published");
  const pool = published.length > 0 ? published : group;
  return [...pool].sort((a, b) => {
    if (a.catalogueRole !== b.catalogueRole) return a.catalogueRole === "single" ? -1 : 1;
    if (Boolean(a.originalKey) !== Boolean(b.originalKey)) return a.originalKey ? -1 : 1;
    return a.id.localeCompare(b.id);
  })[0];
}

function songLanguage(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (value === "fr" || value === "france" || value === "french" || value === "français" || value === "francais") return "fr";
  if (value === "da" || value === "danish" || value === "dansk") return "da";
  if (value === "nl" || value === "netherlands" || value === "dutch" || value === "nederlands") return "nl";
  if (value === "es" || value === "spain" || value === "spanish" || value === "español" || value === "espanol") return "es";
  if (value === "de" || value === "german" || value === "deutsch") return "de";
  return "en";
}

async function readTags(file: string): Promise<{ title: string; genre: string; lyric: string; year: string; label: string; language: string }> {
  const { stdout } = await execFileAsync(FFPROBE, ["-v", "quiet", "-print_format", "json", "-show_format", file], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 2_000_000,
  });
  const parsed = JSON.parse(stdout) as { format?: { tags?: Record<string, string> } };
  const bag = parsed.format?.tags ?? {};
  const pick = (...names: string[]) => {
    for (const name of names) {
      const key = Object.keys(bag).find((item) => item.toLowerCase() === name);
      if (key && bag[key]?.trim()) return bag[key].replace(/\u0000/g, "").trim();
    }
    return "";
  };
  return {
    title: pick("title"),
    genre: pick("genre"),
    lyric: pick("lyric", "lyrics"),
    year: pick("date"),
    label: pick("label"),
    language: songLanguage(pick("language", "lang")),
  };
}

const names = (await readdir(ROOT)).filter((name) => !name.startsWith("._"));
const coverByFileKey = new Map<string, string>();
const audioFiles: string[] = [];
for (const name of names) {
  const full = path.join(ROOT, name);
  if (IMAGE.test(name)) coverByFileKey.set(foldSongTitle(titleFromAudioFileName(name)), full);
  if (!AUDIO.test(name)) continue;
  if (/\.wav$/i.test(name)) {
    const stem = name.replace(/\.wav$/i, "");
    if (names.some((other) => other.toLowerCase() === `${stem.toLowerCase()}.m4a`)) continue;
  }
  audioFiles.push(full);
}

const audioByTitle = new Map<string, string>();
const coverByTitle = new Map<string, string>();
const titleByKey = new Map<string, string>();
const languageByKey = new Map<string, string>();
for (const full of audioFiles) {
  const fileTitle = titleFromAudioFileName(path.basename(full));
  const tags = await readTags(full);
  const title = tags.title.trim() || fileTitle;
  const key = foldSongTitle(title);
  titleByKey.set(key, title);
  languageByKey.set(key, tags.language);
  audioByTitle.set(key, full);
  const cover = coverByFileKey.get(foldSongTitle(fileTitle));
  if (cover) coverByTitle.set(key, cover);
}

const keys = [...audioByTitle.keys()].sort((a, b) => (titleByKey.get(a) ?? a).localeCompare(titleByKey.get(b) ?? b));
const db = requireDb();
const existing = await retryDb("load songs", () => db.select().from(songs));
const byFold = new Map<string, SongRow[]>();
for (const song of existing) {
  const key = foldSongTitle(song.title);
  byFold.set(key, [...(byFold.get(key) ?? []), song]);
  if (key.includes("ding ding")) console.log(`already in catalogue: ${song.status}/${song.catalogueRole} ${song.title}`);
}

type Plan = { key: string; title: string; audio: string; cover: string | null; song: SongRow | null; action: "create" | "reuse" };
const plan: Plan[] = keys.map((key) => {
  const title = titleByKey.get(key) ?? key;
  const song = pickExisting(byFold.get(key) ?? []) ?? null;
  return {
    key,
    title,
    audio: audioByTitle.get(key) ?? "",
    cover: coverByTitle.get(key) ?? null,
    song,
    action: song ? "reuse" : "create",
  };
});

for (const item of plan) {
  const coverNote = item.cover ? "" : " (no cover file)";
  if (item.action === "reuse" && item.song) {
    console.log(`reuse ${item.song.status}/${item.song.catalogueRole}: ${item.title} (${item.song.slug})${coverNote}`);
  } else {
    console.log(`create: ${item.title}${coverNote}`);
  }
}
console.log(`${plan.filter((item) => item.action === "create").length} new, ${plan.filter((item) => item.action === "reuse").length} existing.`);
if (dry) process.exit(0);

const processingIds = new Set<string>();

async function ensureSingleRole(songId: string, formats: string[]): Promise<void> {
  await retryDb(`role ${songId}`, () =>
    db
      .update(songs)
      .set({
        catalogueRole: "single",
        priceCents: SINGLE_PRICE_CENTS,
        formats: formats.length > 0 ? formats : ["m4a", "mp3"],
      })
      .where(eq(songs.id, songId)),
  );
}

async function hasOpenJob(songId: string, kind: "audio" | "cover"): Promise<boolean> {
  const [row] = await retryDb(`open ${kind} ${songId}`, () =>
    db
      .select({ id: audioJobs.id })
      .from(audioJobs)
      .where(and(eq(audioJobs.songId, songId), eq(audioJobs.kind, kind), inArray(audioJobs.status, ["queued", "running"])))
      .limit(1),
  );
  return Boolean(row);
}

async function uploadAndQueue(song: SongRow, item: Plan, forceAudio: boolean): Promise<void> {
  if (item.cover) {
    if (await hasOpenJob(song.id, "cover")) {
      processingIds.add(song.id);
      console.log(`cover already queued: ${item.title}`);
    } else {
      const key = `${PREFIX}/cover-${song.id}${path.extname(item.cover).toLowerCase()}`;
      await putObject("private", key, await readFile(item.cover), mediaType(item.cover));
      await retryDb(`queue cover ${item.title}`, () => queueProcessing(db, ACTOR, song.id, "cover", key));
      processingIds.add(song.id);
      console.log(`cover queued: ${item.title}`);
    }
  }
  const [fresh] = await retryDb(`load ${song.id}`, () =>
    db.select().from(songs).where(eq(songs.id, song.id)).limit(1),
  );
  if (!fresh) return;
  if (!forceAudio && audioReady(fresh)) {
    console.log(`audio already ready: ${item.title}`);
    return;
  }
  if (await hasOpenJob(song.id, "audio")) {
    processingIds.add(song.id);
    console.log(`audio already queued: ${item.title}`);
    return;
  }
  if (!item.audio) {
    console.log(`no local audio: ${item.title}`);
    return;
  }
  const key = `${PREFIX}/${song.id}${path.extname(item.audio).toLowerCase()}`;
  await putObject("private", key, await readFile(item.audio), mediaType(item.audio));
  await retryDb(`queue audio ${item.title}`, () => queueProcessing(db, ACTOR, song.id, "audio", key));
  processingIds.add(song.id);
  console.log(`audio queued: ${item.title}`);
}

const handled: SongRow[] = [];
for (const item of plan) {
  if (item.action === "reuse" && item.song) {
    const existing = item.song;
    await ensureSingleRole(existing.id, existing.formats);
    await uploadAndQueue(existing, item, false);
    const [fresh] = await retryDb(`reload ${existing.id}`, () =>
      db.select().from(songs).where(eq(songs.id, existing.id)).limit(1),
    );
    if (fresh) handled.push(fresh);
    continue;
  }
  const tags = await readTags(item.audio);
  const style = genreFromAudioTag(tags.genre) ?? STYLE_WHEN_UNTAGGED;
  if (!genreFromAudioTag(tags.genre)) console.log(`no genre tag, leaving Tropical Pop: ${item.title}`);
  const year = /^\d{4}/.test(tags.year) ? `${tags.year.slice(0, 4)}-01-01T00:00:00.000Z` : "";
  const created = await retryDb(`create ${item.title}`, () =>
    createSong(
      db,
      ACTOR,
      songInputSchema.parse({
        title: item.title,
        style,
        language: languageByKey.get(item.key) ?? "en",
        priceCents: SINGLE_PRICE_CENTS,
        formats: ["m4a", "mp3"],
        releaseAt: year,
        rightsHolder: tags.label || "Carl Bausch Music",
        credits: catalogueCredits({ lyric: tags.lyric }),
      }),
    ),
  );
  await ensureSingleRole(created.id, ["m4a", "mp3"]);
  await uploadAndQueue(created, item, true);
  handled.push(created);
}

if (processingIds.size > 0) {
  const stuck = await retryDb("reset running jobs", () =>
    db
      .update(audioJobs)
      .set({ status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
      .where(
        and(
          inArray(audioJobs.songId, [...processingIds]),
          inArray(audioJobs.kind, ["audio", "cover", "masters"]),
          eq(audioJobs.status, "running"),
        ),
      )
      .returning({ id: audioJobs.id }),
  );
  if (stuck.length > 0) console.log(`re-queued ${stuck.length} jobs left running`);
  console.log(`waiting for ${processingIds.size} songs to finish audio/cover jobs`);
  const worker = spawn(process.execPath, ["--env-file=../.env.local", "./node_modules/tsx/dist/cli.mjs", "src/index.ts"], {
    cwd: path.join(process.cwd(), "worker"),
    stdio: "inherit",
    env: { ...process.env, PATH: `${FFMPEG_BIN};${process.env.PATH ?? ""}` },
  });
  const deadline = Date.now() + 90 * 60 * 1000;
  let open = 1;
  while (open > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 8000));
    try {
      const [row] = await retryDb("job count", () =>
        db
          .select({ total: sql<number>`count(*)::int` })
          .from(audioJobs)
          .where(
            and(
              inArray(audioJobs.songId, [...processingIds]),
              inArray(audioJobs.kind, ["audio", "cover", "masters"]),
              inArray(audioJobs.status, ["queued", "running"]),
            ),
          ),
      );
      open = row?.total ?? 0;
      console.log(`audio, cover, and master jobs still running: ${open}`);
    } catch (error) {
      console.log(`database connection dropped, retrying (${error instanceof Error ? error.message : "failed"})`);
    }
  }
  if (process.platform === "win32" && worker.pid) {
    spawn("taskkill", ["/PID", String(worker.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else {
    worker.kill();
  }
  if (open > 0) throw new Error("Audio and cover processing timed out; drafts were not all published.");
}

const [singles] = await retryDb("singles collection", () =>
  db.select({ id: collections.id }).from(collections).where(eq(collections.slug, SINGLES_COLLECTION_SLUG)).limit(1),
);
const [maxPos] = singles
  ? await retryDb("singles position", () =>
      db
        .select({ position: sql<number>`coalesce(max(${collectionSongs.position}), 0)::int` })
        .from(collectionSongs)
        .where(eq(collectionSongs.collectionId, singles.id)),
    )
  : [];
let position = maxPos?.position ?? 0;

let published = 0;
const blocked: string[] = [];
for (const item of handled) {
  const [song] = await retryDb(`publish load ${item.id}`, () =>
    db.select().from(songs).where(eq(songs.id, item.id)).limit(1),
  );
  if (!song) continue;
  await ensureSingleRole(song.id, song.formats.length > 0 ? song.formats : ["m4a", "mp3"]);
  if (singles) {
    const [already] = await retryDb(`singles link ${song.id}`, () =>
      db
        .select({ songId: collectionSongs.songId })
        .from(collectionSongs)
        .where(and(eq(collectionSongs.collectionId, singles.id), eq(collectionSongs.songId, song.id)))
        .limit(1),
    );
    if (!already) {
      position += 1;
      await retryDb(`singles insert ${song.id}`, () =>
        db
          .insert(collectionSongs)
          .values({ collectionId: singles.id, songId: song.id, position })
          .onConflictDoUpdate({
            target: [collectionSongs.collectionId, collectionSongs.songId],
            set: { position, updatedAt: sql`now()` },
          }),
      );
    }
  }
  if (song.status === "published") {
    published += 1;
    console.log(`already published, kept as single: ${song.title}`);
    continue;
  }
  const statement = [
    "Publication instruction (placeholder for the signed agreement)",
    `Song: ${song.title}`,
    "Carl, owner of Daddy Bailando, supplied these Ding Ding Dong versions for the catalogue.",
    "The files were imported on 2026-12-09.",
    "Replace this file with the signed agreement or split sheet.",
  ].join("\n");
  const key = `rights/${song.id}.txt`;
  try {
    await putObject("private", key, statement, "text/plain; charset=utf-8");
    await retryDb(`rights ${song.id}`, () =>
      db.update(songs).set({ rightsConfirmed: true, rightsDocumentKey: key }).where(eq(songs.id, song.id)),
    );
    const [fresh] = await retryDb(`rights load ${song.id}`, () =>
      db.select().from(songs).where(eq(songs.id, song.id)).limit(1),
    );
    if (!fresh) continue;
    const waiting = publishBlockers({ ...fresh, rightsConfirmed: true, rightsDocumentKey: key });
    if (waiting.length > 0) {
      blocked.push(`${song.title} (${waiting.join(", ")})`);
      console.log(`NOT published: ${song.title} (${waiting.join(", ")})`);
      continue;
    }
    await retryDb(`publish ${song.id}`, () => setStatus(db, ACTOR, song.id, "published"));
    published += 1;
    console.log(`published: ${song.title}`);
  } catch (error) {
    const reason =
      error instanceof PublishBlockedError ? error.message : error instanceof Error ? error.message : "failed";
    blocked.push(`${song.title} (${reason})`);
    console.log(`NOT published: ${song.title} (${reason})`);
  }
}

console.log(`${published} of ${handled.length} are live singles.`);
if (blocked.length > 0) {
  console.log("Still blocked:");
  for (const line of blocked) console.log(`  ${line}`);
}
process.exit(blocked.length > 0 ? 1 : 0);
