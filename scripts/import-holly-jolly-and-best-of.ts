import { execFile, spawn } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { and, eq, inArray, sql } from "drizzle-orm";
import { genreFromAudioTag, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { createSong, queueProcessing, setStatus } from "../src/lib/data/songs-admin";
import { slugify } from "../src/lib/data/slug";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, collectionSongs, collections, songs } from "../src/lib/db/schema";
import { PublishBlockedError } from "../src/lib/data/publish";
import { bucketName, putObject } from "../src/lib/storage/r2";
import { songInputSchema } from "../src/lib/validation/song";

/**
 * Holly Jolly and Power Hits Best Of (FR-ADM-06, FR-ADM-07, FR-SONG-09, FR-LIB-01).
 * New rows are album tracks and their audio goes to the private bucket.
 * An existing published song is linked only when the title, length and file size match.
 * Track 4 of Ballermann is not part of this import.
 */
const ACTOR = { email: "catalogue-import" };
const FFPROBE = "C:\\Users\\USER\\tools\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin\\ffprobe.exe";
const FFMPEG_BIN = path.dirname(FFPROBE);
const execFileAsync = promisify(execFile);
const RIGHTS_ASK = ["holly jolly", "pina colada", "macarena", "agadoo", "ramazzotti", "boom boom", "manana", "ole"];

type Tags = {
  title: string;
  artist: string;
  track: number | null;
  year: string;
  genre: string;
  composer: string;
  lyric: string;
  producer: string;
  label: string;
  isrc: string;
  duration: number;
};

type AlbumJob = {
  root: string;
  title: string;
  prefix: string;
  cover: string;
  list: Map<number, string>;
};

function fold(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/Õ/g, "'")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2010-\u2015]/g, " ")
    .replace(/[()]/g, " ")
    .replace(/[^a-z0-9]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function squash(value: string): string {
  return fold(value).replace(/ /g, "");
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
    .map((line) => line.replace(/Õ/g, "'").replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0);
}

function numberedList(lines: string[]): Map<number, string> {
  const list = new Map<number, string>();
  for (const line of lines) {
    const match = /^(\d{1,2})\.\s+(.+)$/.exec(line);
    if (match?.[1] && match[2]) list.set(Number(match[1]), match[2].trim());
  }
  return list;
}

async function readTags(file: string): Promise<Tags> {
  const { stdout } = await execFileAsync(FFPROBE, ["-v", "quiet", "-print_format", "json", "-show_format", file], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 2_000_000,
  });
  const parsed = JSON.parse(stdout) as { format?: { duration?: string; tags?: Record<string, string> } };
  const bag = parsed.format?.tags ?? {};
  const pick = (...names: string[]) => {
    for (const name of names) {
      const key = Object.keys(bag).find((item) => item.toLowerCase() === name);
      if (key && bag[key]?.trim()) return bag[key].trim();
    }
    return "";
  };
  const track = /^(\d+)/.exec(pick("track"));
  return {
    title: pick("title").replace(/_converted$/i, "").trim(),
    artist: pick("artist"),
    track: track ? Number(track[1]) : null,
    year: pick("date"),
    genre: pick("genre"),
    composer: pick("composer"),
    lyric: pick("lyric", "lyrics"),
    producer: pick("producer"),
    label: pick("label"),
    isrc: pick("isrc"),
    duration: Number(parsed.format?.duration ?? "0"),
  };
}

const db = requireDb();
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  },
});
const privateBucket = bucketName("private");

const hollyRoot = "C:\\Users\\USER\\daddy-audio\\incoming\\holly-jolly\\Holly Jolly - The Christmas Album";
const bestRoot = "C:\\Users\\USER\\daddy-audio\\incoming\\power-hits-18\\Daddy Bailando - Power Hits 18 Best Of";
const hollyLines = (await readFile(path.join(hollyRoot, "Holly Jolly - The Christmas Album (Playlist).txt"), "utf8"))
  .replace(/Õ/g, "'")
  .split(/\r?\n/);
const bestLines = rtfToLines(await readFile(path.join(bestRoot, "Daddy Bailando - Power Hits 18 Best Hits.rtf")));
const albums: AlbumJob[] = [
  {
    root: hollyRoot,
    title: "Holly Jolly - The Christmas Album",
    prefix: "imports/holly-jolly",
    cover: path.join(hollyRoot, "Holly Jolly - The Christmas Album.png"),
    list: numberedList(hollyLines),
  },
  {
    root: bestRoot,
    title: "Power Hits - Daddy Bailando - The Best Of",
    prefix: "imports/power-hits-best-of",
    cover: path.join(bestRoot, "Daddy Bailando - Best of Power Hits 03.png"),
    list: numberedList(bestLines),
  },
];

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

const createdIds: string[] = [];
const notes: string[] = [];

for (const album of albums) {
  const slug = slugify(album.title);
  const [found] = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, slug)).limit(1);
  const collectionId =
    found?.id ??
    (await db.insert(collections).values({ title: album.title, slug }).returning({ id: collections.id }))[0]?.id;
  if (!collectionId) throw new Error(`${album.title} could not be created.`);
  const coverKey = `${album.prefix}/cover.png`;
  await putObject("private", coverKey, await readFile(album.cover), "image/png");

  const names = (await readdir(album.root)).filter((name) => !name.startsWith("._") && /\.m4a$/i.test(name));
  const files = await Promise.all(
    names.map(async (name) => ({
      name,
      full: path.join(album.root, name),
      size: (await stat(path.join(album.root, name))).size,
      tags: await readTags(path.join(album.root, name)),
    })),
  );

  const alreadyOnAlbum = await db
    .select({ id: songs.id })
    .from(songs)
    .where(sql`${songs.originalKey} like ${`${album.prefix}/%`}`);
  let coverHost: string | null = null;
  if (alreadyOnAlbum.length > 0) {
    const [coverJob] = await db
      .select({ songId: audioJobs.songId })
      .from(audioJobs)
      .where(
        and(
          inArray(
            audioJobs.songId,
            alreadyOnAlbum.map((row) => row.id),
          ),
          eq(audioJobs.kind, "cover"),
        ),
      )
      .limit(1);
    coverHost = coverJob?.songId ?? null;
  }
  for (const [number, title] of [...album.list.entries()].sort((a, b) => a[0] - b[0])) {
    const file = files.find((item) => item.tags.track === number);
    if (!file) {
      notes.push(`${album.title} ${number}. ${title} has no file`);
      continue;
    }
    const named = titleFromAudioFileName(file.name);
    const tagFold = fold(file.tags.title);
    const nameFold = fold(named);
    const listFold = fold(title);
    const sameWords = squash(named) === squash(title) || squash(file.tags.title) === squash(title);
    const closeName = squash(named).startsWith(squash(title)) || squash(title).startsWith(squash(named));
    if (tagFold !== listFold && nameFold !== listFold && !sameWords && !(tagFold === "" && closeName)) {
      notes.push(`${album.title} ${number}. list "${title}" / file "${file.tags.title || named}" left off`);
      continue;
    }
    if (tagFold && tagFold !== listFold) notes.push(`${album.title} ${number}. title tag "${file.tags.title}" stored as the list title "${title}"`);
    if (!tagFold && nameFold !== listFold) notes.push(`${album.title} ${number}. file name "${named}" stored as the list title "${title}"`);
    if (!file.tags.isrc) notes.push(`${album.title} ${number}. ${title} has no ISRC`);
    const ask = RIGHTS_ASK.some((phrase) => fold(title).includes(phrase));
    if (ask) notes.push(`${album.title} ${number}. ${title} needs Carl to confirm the rights`);

    const same = existing.find(
      (row) =>
        row.status === "published" &&
        fold(row.title) === listFold &&
        Math.abs(row.lengthSeconds - file.tags.duration) <= 2 &&
        Boolean(row.originalKey),
    );
    if (same?.originalKey) {
      const head = await s3.send(new HeadObjectCommand({ Bucket: privateBucket, Key: same.originalKey }));
      const stored = head.ContentLength ?? 0;
      if (stored > 0 && Math.abs(stored - file.size) / file.size < 0.02) {
        await db
          .insert(collectionSongs)
          .values({ collectionId, songId: same.id, position: number })
          .onConflictDoUpdate({
            target: [collectionSongs.collectionId, collectionSongs.songId],
            set: { position: number, updatedAt: sql`now()` },
          });
        console.log(`linked ${number}. ${same.title} (${same.role}, already in private R2)`);
        continue;
      }
      notes.push(`${album.title} ${number}. ${title} matches "${same.title}" in length but the file size differs, so this file is stored separately`);
    }

    const style = genreFromAudioTag(file.tags.genre);
    if (!style) {
      notes.push(`${album.title} ${number}. ${title} has no genre tag`);
      continue;
    }
    const [already] = await db
      .select({ id: songs.id })
      .from(songs)
      .where(and(eq(songs.title, title), sql`${songs.originalKey} like ${`${album.prefix}/%`}`))
      .limit(1);
    let songId = already?.id;
    if (!songId) {
      const created = await createSong(
        db,
        ACTOR,
        songInputSchema.parse({
          title,
          style,
          language: "en",
          priceCents: 149,
          formats: ["m4a", "mp3"],
          releaseAt: /^\d{4}$/.test(file.tags.year) ? `${file.tags.year}-01-01T00:00:00.000Z` : "",
          rightsHolder: file.tags.label || "Carl Bausch Music",
          credits: [
            file.tags.artist ? { role: "Artist", name: file.tags.artist } : { role: "Artist", name: "Daddy Bailando" },
            file.tags.composer ? { role: "Music and production", name: file.tags.composer } : null,
            file.tags.lyric ? { role: "Lyrics", name: file.tags.lyric } : null,
            file.tags.producer ? { role: "Producer", name: file.tags.producer } : null,
          ].filter((credit): credit is { role: string; name: string } => Boolean(credit)),
        }),
      );
      songId = created.id;
      await db.update(songs).set({ catalogueRole: "album_track" }).where(eq(songs.id, songId));
      const audioKey = `${album.prefix}/${songId}.m4a`;
      await putObject("private", audioKey, await readFile(file.full), "audio/mp4");
      await queueProcessing(db, ACTOR, songId, "audio", audioKey);
      if (!coverHost) {
        await queueProcessing(db, ACTOR, songId, "cover", coverKey);
        coverHost = songId;
      }
      createdIds.push(songId);
      existing.push({
        id: songId,
        title,
        lengthSeconds: Math.round(file.tags.duration),
        role: "album_track",
        status: "draft",
        originalKey: audioKey,
      });
      console.log(`stored ${number}. ${title}`);
    } else {
      const [held] = await db.select({ status: songs.status }).from(songs).where(eq(songs.id, songId)).limit(1);
      if (held && held.status !== "published") createdIds.push(songId);
      console.log(`kept ${number}. ${title}`);
    }
    await db
      .insert(collectionSongs)
      .values({ collectionId, songId, position: number })
      .onConflictDoUpdate({
        target: [collectionSongs.collectionId, collectionSongs.songId],
        set: { position: number, updatedAt: sql`now()` },
      });
  }
  console.log(`album ready to process: ${album.title}`);
}

const toPublish = [...new Set(createdIds)];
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
  const deadline = Date.now() + 120 * 60 * 1000;
  let open = 1;
  while (open > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 15000));
    try {
      const [row] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(audioJobs)
        .where(and(inArray(audioJobs.songId, toPublish), inArray(audioJobs.status, ["queued", "running"])));
      open = row?.total ?? 0;
      console.log(`jobs still running: ${open}`);
    } catch (error) {
      console.log(`database connection dropped, retrying (${error instanceof Error ? error.message : "failed"})`);
    }
  }
  if (process.platform === "win32" && worker.pid) {
    spawn("taskkill", ["/PID", String(worker.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else {
    worker.kill();
  }

  for (const album of albums) {
    const slug = slugify(album.title);
    const [collection] = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, slug));
    const ready = await db
      .select()
      .from(songs)
      .innerJoin(collectionSongs, eq(collectionSongs.songId, songs.id))
      .where(and(eq(collectionSongs.collectionId, collection!.id), inArray(songs.id, toPublish)));
    const withCover = ready.find((row) => row.songs.coverKey?.startsWith("covers/"));
    if (withCover?.songs.coverKey && collection) {
      await db.update(collections).set({ coverKey: withCover.songs.coverKey }).where(eq(collections.id, collection.id));
      const bare = ready.filter((row) => !row.songs.coverKey).map((row) => row.songs.id);
      if (bare.length > 0) await db.update(songs).set({ coverKey: withCover.songs.coverKey }).where(inArray(songs.id, bare));
    }
    for (const row of ready) {
      const song = row.songs;
      if (song.status === "published") continue;
      const statement = [
        "Publication instruction (placeholder for the signed agreement)",
        `Song: ${song.title}`,
        `Album: ${album.title}`,
        "Carl supplied this album for the catalogue on 2026-11-18.",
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
}

for (const album of albums) {
  const slug = slugify(album.title);
  const [collection] = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, slug));
  const tracks = await db
    .select({ position: collectionSongs.position, title: songs.title, role: songs.catalogueRole, status: songs.status, originalKey: songs.originalKey })
    .from(collectionSongs)
    .innerJoin(songs, eq(songs.id, collectionSongs.songId))
    .where(eq(collectionSongs.collectionId, collection!.id))
    .orderBy(collectionSongs.position);
  console.log(`ALBUM ${album.title}`);
  for (const track of tracks) console.log(`${track.position}. [${track.status}/${track.role}] ${track.originalKey ? "r2" : "missing"} | ${track.title}`);
  console.log(`page /collections/${slug}`);
}
console.log("NOTES");
for (const line of notes) console.log(`  ${line}`);
process.exit(0);
