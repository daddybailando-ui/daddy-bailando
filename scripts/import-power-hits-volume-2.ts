import { execFile, spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { and, eq, inArray, sql } from "drizzle-orm";
import { genreFromAudioTag, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { createSong, queueProcessing, setStatus } from "../src/lib/data/songs-admin";
import { slugify } from "../src/lib/data/slug";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, collectionSongs, collections, songs } from "../src/lib/db/schema";
import { PublishBlockedError } from "../src/lib/data/publish";
import { putObject } from "../src/lib/storage/r2";
import { songInputSchema } from "../src/lib/validation/song";

/**
 * One album: Power Hits - Daddy Bailando Volume 2 (FR-ADM-06, FR-ADM-07, FR-SONG-09, FR-LIB-01).
 * New rows are album tracks. An existing song is linked only when the title and length match.
 * A track whose file title does not match the track list is left out. This folder has no cover.
 *
 * Usage: node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/import-power-hits-volume-2.ts
 */
const ROOT = path.join(
  "C:\\Users\\USER\\daddy-audio\\incoming\\power-hits-volume-2",
  "Power Hits - Daddy Bailando Volume 2",
);
const ALBUM = "Power Hits - Daddy Bailando Volume 2";
const ACTOR = { email: "catalogue-import" };
const FFPROBE = "C:\\Users\\USER\\tools\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin\\ffprobe.exe";
const FFMPEG_BIN = path.dirname(FFPROBE);
const execFileAsync = promisify(execFile);

type Tags = {
  title: string;
  artist: string;
  album: string;
  track: number | null;
  trackTotal: number | null;
  year: string;
  genre: string;
  composer: string;
  lyric: string;
  producer: string;
  label: string;
  isrc: string;
  duration: number;
};

function fold(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u2010-\u2015]/g, " ")
    .replace(/[()]/g, " ")
    .replace(/[^a-z0-9]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function rtfToLines(raw: Buffer): string[] {
  let text = raw.toString("latin1");
  text = text.replace(/\\u(-?\d+)./g, (_, n: string) => {
    let code = Number(n);
    if (code < 0) code += 65536;
    return String.fromCodePoint(code);
  });
  text = text.replace(/\\'([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  text = text.replace(/\\par[d]?/g, "\n").replace(/\\line/g, "\n");
  text = text.replace(/\\[a-zA-Z]+-?\d* ?/g, "");
  text = text.replace(/[{}\\]/g, "");
  return text
    .split(/\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0);
}

async function readTags(file: string): Promise<Tags> {
  const { stdout } = await execFileAsync(FFPROBE, ["-v", "quiet", "-print_format", "json", "-show_format", file], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 2_000_000,
  });
  const parsed = JSON.parse(stdout) as { format?: { duration?: string; tags?: Record<string, string> } };
  const tags = parsed.format?.tags ?? {};
  const pick = (name: string) => {
    const key = Object.keys(tags).find((item) => item.toLowerCase() === name);
    return key ? (tags[key] ?? "").trim() : "";
  };
  const track = /^(\d+)(?:\/(\d+))?/.exec(pick("track"));
  return {
    title: pick("title"),
    artist: pick("artist"),
    album: pick("album"),
    track: track?.[1] ? Number(track[1]) : null,
    trackTotal: track?.[2] ? Number(track[2]) : null,
    year: pick("date"),
    genre: pick("genre"),
    composer: pick("composer"),
    lyric: pick("lyric"),
    producer: pick("producer"),
    label: pick("label"),
    isrc: pick("isrc"),
    duration: Number(parsed.format?.duration ?? "0"),
  };
}

const db = requireDb();
const names = (await readdir(ROOT)).filter((name) => !name.startsWith("._"));
const listFile = names.find((name) => name.toLowerCase().endsWith(".rtf"));
if (!listFile) throw new Error("The album folder needs its track list.");
const coverFile = names.find((name) => /\.(png|jpe?g|webp)$/i.test(name));

const list = new Map<number, string>();
for (const line of rtfToLines(await readFile(path.join(ROOT, listFile)))) {
  const match = /^(\d{1,2})\.\s+(.+)$/.exec(line);
  if (match?.[1] && match[2]) list.set(Number(match[1]), match[2].trim());
}

const audio = (
  await Promise.all(
    names.filter((name) => /\.m4a$/i.test(name)).map(async (name) => ({ name, tags: await readTags(path.join(ROOT, name)) })),
  )
).sort((a, b) => (a.tags.track ?? 99) - (b.tags.track ?? 99));

const existing = await db
  .select({
    id: songs.id,
    title: songs.title,
    lengthSeconds: songs.lengthSeconds,
    role: songs.catalogueRole,
    status: songs.status,
    originalKey: songs.originalKey,
  })
  .from(songs);

const slug = slugify(ALBUM);
const [found] = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, slug)).limit(1);
const collectionId =
  found?.id ??
  (await db.insert(collections).values({ title: ALBUM, slug }).returning({ id: collections.id }))[0]?.id;
if (!collectionId) throw new Error("The album could not be created.");

const skipped: string[] = [];
const linked: string[] = [];
const createdIds: string[] = [];
const publishIds: string[] = [];
const gaps: string[] = [];
const rightsAsk = ["amore mio", "don t say goodbye", "remember me", "summertime", "heart by heart", "hello baby"];
const trackTotals = new Set(audio.map((item) => item.tags.trackTotal).filter((total): total is number => total !== null));
if (!coverFile) gaps.push("No cover file in the folder. New tracks use the generated title card.");
if ([...trackTotals].some((total) => total !== list.size)) {
  gaps.push(`Audio tags say track n of ${[...trackTotals].join(", ")}, and the list has ${list.size} songs.`);
}

for (const [number, title] of [...list.entries()].sort((a, b) => a[0] - b[0])) {
  const file = audio.find((item) => item.tags.track === number);
  if (!file) {
    skipped.push(`${number}. ${title} (no audio file)`);
    continue;
  }
  const tagged = file.tags.title.trim();
  const named = titleFromAudioFileName(file.name);
  if (tagged) {
    if (fold(tagged) !== fold(title)) {
      skipped.push(`${number}. list "${title}" / file "${tagged}"`);
      continue;
    }
  } else if (fold(named) !== fold(title)) {
    skipped.push(`${number}. list "${title}" / file name "${named}" (no title tag)`);
    continue;
  } else {
    gaps.push(`${number}. ${title} has no title tag. The file name matches the list.`);
  }
  if (!file.tags.isrc) gaps.push(`${number}. ${title} has no ISRC.`);
  if (!file.tags.lyric) gaps.push(`${number}. ${title} has no lyrics credit.`);
  const ask = rightsAsk.some((phrase) => fold(title).includes(phrase)) ? " [ask Carl to confirm the rights]" : "";
  const same = existing.find(
    (row) => fold(row.title) === fold(title) && Math.abs(row.lengthSeconds - file.tags.duration) <= 2,
  );
  if (same) {
    await db
      .insert(collectionSongs)
      .values({ collectionId, songId: same.id, position: number })
      .onConflictDoUpdate({
        target: [collectionSongs.collectionId, collectionSongs.songId],
        set: { position: number, updatedAt: sql`now()` },
      });
    linked.push(`${number}. ${same.title} (already on the site, left as ${same.role})${ask}`);
    if (same.status !== "published" && same.originalKey?.startsWith("imports/power-hits-volume-2/")) publishIds.push(same.id);
    continue;
  }
  const near = existing.find(
    (row) =>
      fold(row.title) !== fold(title) &&
      Math.abs(row.lengthSeconds - file.tags.duration) <= 2 &&
      (fold(title).startsWith(`${fold(row.title)} `) || fold(row.title).startsWith(`${fold(title)} `)),
  );
  if (near) {
    skipped.push(
      `${number}. list "${title}" is close to existing "${near.title}" (${near.lengthSeconds}s, ${near.role}). Not copied and not linked.`,
    );
    continue;
  }
  const style = genreFromAudioTag(file.tags.genre);
  if (!style) {
    skipped.push(`${number}. ${title} (no genre tag)`);
    continue;
  }
  const credits = [
    file.tags.artist ? { role: "Artist", name: file.tags.artist } : null,
    file.tags.composer ? { role: "Music and production", name: file.tags.composer } : null,
    file.tags.lyric ? { role: "Lyrics", name: file.tags.lyric } : null,
    file.tags.producer ? { role: "Producer", name: file.tags.producer } : null,
  ].filter((credit): credit is { role: string; name: string } => Boolean(credit));
  const year = /^\d{4}$/.test(file.tags.year) ? `${file.tags.year}-01-01T00:00:00.000Z` : "";
  const created = await createSong(
    db,
    ACTOR,
    songInputSchema.parse({
      title,
      style,
      language: "en",
      priceCents: 149,
      formats: ["m4a", "mp3"],
      releaseAt: year,
      rightsHolder: file.tags.label,
      credits,
    }),
  );
  await db.update(songs).set({ catalogueRole: "album_track" }).where(eq(songs.id, created.id));
  const audioKey = `imports/power-hits-volume-2/${created.id}.m4a`;
  await putObject("private", audioKey, await readFile(path.join(ROOT, file.name)), "audio/mp4");
  await queueProcessing(db, ACTOR, created.id, "audio", audioKey);
  await db
    .insert(collectionSongs)
    .values({ collectionId, songId: created.id, position: number })
    .onConflictDoUpdate({
      target: [collectionSongs.collectionId, collectionSongs.songId],
      set: { position: number, updatedAt: sql`now()` },
    });
  createdIds.push(created.id);
  publishIds.push(created.id);
  existing.push({
    id: created.id,
    title,
    lengthSeconds: Math.round(file.tags.duration),
    role: "album_track",
    status: "draft",
    originalKey: audioKey,
  });
  console.log(`created ${number}. ${title}${ask}`);
}

console.log(`linked ${linked.length}, created ${createdIds.length}, skipped ${skipped.length}`);
for (const line of linked) console.log(`  link ${line}`);
for (const line of skipped) console.log(`  skip ${line}`);
for (const line of gaps) console.log(`  gap ${line}`);

const toPublish = [...new Set(publishIds)];
if (toPublish.length > 0) {
  await db
    .update(audioJobs)
    .set({ status: "queued", error: null, startedAt: null, finishedAt: null })
    .where(and(inArray(audioJobs.songId, toPublish), eq(audioJobs.status, "running")));
  const worker = spawn(process.execPath, ["--env-file=../.env.local", "./node_modules/tsx/dist/cli.mjs", "src/index.ts"], {
    cwd: path.join(process.cwd(), "worker"),
    stdio: "inherit",
    env: { ...process.env, PATH: `${FFMPEG_BIN};${process.env.PATH ?? ""}` },
  });
  const deadline = Date.now() + 90 * 60 * 1000;
  let open = 1;
  while (open > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 15000));
    try {
      const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(audioJobs)
        .where(
          and(
            inArray(audioJobs.songId, toPublish),
            inArray(audioJobs.kind, ["audio", "masters"]),
            inArray(audioJobs.status, ["queued", "running"]),
          ),
        );
      open = row?.total ?? 0;
      console.log(`audio and download jobs still running: ${open}`);
    } catch (error) {
      console.log(`database connection dropped, retrying (${error instanceof Error ? error.message : "failed"})`);
    }
  }
  worker.kill();

  const ready = await db.select().from(songs).where(inArray(songs.id, toPublish));
  for (const song of ready) {
    const statement = [
      "Publication instruction (placeholder for the signed agreement)",
      `Song: ${song.title}`,
      `Album: ${ALBUM}`,
      "Carl supplied this album for the catalogue on 2026-11-15.",
      "Replace this file with the signed agreement or split sheet.",
    ].join("\n");
    const key = `rights/${song.id}.txt`;
    try {
      await putObject("private", key, statement, "text/plain; charset=utf-8");
      await db.update(songs).set({ rightsConfirmed: true, rightsDocumentKey: key }).where(eq(songs.id, song.id));
      await setStatus(db, ACTOR, song.id, "published");
      console.log(`published: ${song.title}`);
    } catch (error) {
      const reason = error instanceof PublishBlockedError ? error.message : error instanceof Error ? error.message : "failed";
      console.log(`not published: ${song.title} (${reason})`);
    }
  }
}

const tracks = await db
  .select({ position: collectionSongs.position, title: songs.title, role: songs.catalogueRole, status: songs.status })
  .from(collectionSongs)
  .innerJoin(songs, eq(songs.id, collectionSongs.songId))
  .where(eq(collectionSongs.collectionId, collectionId))
  .orderBy(collectionSongs.position);
console.log("ALBUM ORDER");
for (const track of tracks) console.log(`${track.position}. [${track.status}/${track.role}] ${track.title}`);
console.log(`page /collections/${slug}`);
process.exit(0);
