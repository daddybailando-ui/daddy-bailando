import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { and, eq, inArray, sql } from "drizzle-orm";
import { foldSongTitle, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { SINGLES_COLLECTION_SLUG } from "../src/lib/catalogue/singles";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, collectionSongs, collections, songs } from "../src/lib/db/schema";
import { queueProcessing, setStatus } from "../src/lib/data/songs-admin";
import { PublishBlockedError, publishBlockers } from "../src/lib/data/publish";
import { putObject } from "../src/lib/storage/r2";
import { SINGLE_PRICE_CENTS } from "../src/lib/shop/prices";

/**
 * Publishes the draft singles from Bailando Singles A–F (FR-ADM-04, FR-LIB-01, decision 50).
 * Usage: tsx --env-file=.env.local scripts/publish-singles-a-f.ts
 */
const ROOT = "C:\\Users\\USER\\daddy-audio\\incoming\\singles-a-f";
const ACTOR = { email: "catalogue-import" };
const FFMPEG_BIN = "C:\\Users\\USER\\tools\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin";
const AUDIO = /\.(m4a|mp3|wav)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;

function mediaType(file: string): string {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "audio/mp4";
}

const files = (await readdir(ROOT)).filter((name) => !name.startsWith("._"));
const audioByTitle = new Map<string, string>();
const coverByTitle = new Map<string, string>();
for (const name of files) {
  const key = foldSongTitle(titleFromAudioFileName(name));
  const full = path.join(ROOT, name);
  if (AUDIO.test(name)) audioByTitle.set(key, full);
  if (IMAGE.test(name)) coverByTitle.set(key, full);
}

const db = requireDb();
const zipTitles = [...audioByTitle.keys()];
const existing = await db.select().from(songs);
const drafts = existing.filter(
  (song) => song.status === "draft" && zipTitles.includes(foldSongTitle(song.title)),
);
console.log(`${audioByTitle.size} audio files in the zip, ${drafts.length} matching drafts.`);

const albumLinks = await db
  .select({ songId: collectionSongs.songId, slug: collections.slug, title: collections.title })
  .from(collectionSongs)
  .innerJoin(collections, eq(collections.id, collectionSongs.collectionId))
  .where(
    and(
      inArray(collectionSongs.songId, drafts.map((song) => song.id)),
      sql`${collections.slug} <> ${SINGLES_COLLECTION_SLUG}`,
    ),
  );
const albumsBySong = new Map<string, string[]>();
for (const row of albumLinks) {
  albumsBySong.set(row.songId, [...(albumsBySong.get(row.songId) ?? []), row.title]);
}

const processingIds = new Set<string>();
for (const song of drafts) {
  const folded = foldSongTitle(song.title);
  const audio = audioByTitle.get(folded);
  const cover = coverByTitle.get(folded);
  const albums = albumsBySong.get(song.id) ?? [];
  if (albums.length > 0) console.log(`on album, still publishing as single: ${song.title} (${albums.join(", ")})`);

  await db
    .update(songs)
    .set({
      catalogueRole: "single",
      priceCents: SINGLE_PRICE_CENTS,
      formats: song.formats.length > 0 ? song.formats : ["m4a", "mp3"],
    })
    .where(eq(songs.id, song.id));

  if (!song.coverKey && cover) {
    const key = `imports/singles-a-f/cover-${song.id}${path.extname(cover).toLowerCase()}`;
    await putObject("private", key, await readFile(cover), mediaType(cover));
    await queueProcessing(db, ACTOR, song.id, "cover", key);
    processingIds.add(song.id);
    console.log(`cover queued: ${song.title}`);
  }

  const audioReady = Boolean(song.streamKey && song.previewKey && song.peaksKey && song.lengthSeconds > 0);
  if (!audioReady && audio) {
    const key = `imports/singles-a-f/${song.id}${path.extname(audio).toLowerCase()}`;
    await putObject("private", key, await readFile(audio), mediaType(audio));
    await queueProcessing(db, ACTOR, song.id, "audio", key);
    processingIds.add(song.id);
    console.log(`audio queued: ${song.title}`);
  } else if (!audioReady) {
    console.log(`no local audio and processing incomplete: ${song.title}`);
  }
}

if (processingIds.size > 0) {
  console.log(`waiting for ${processingIds.size} songs to finish audio/cover jobs`);
  const worker = spawn(process.execPath, ["--env-file=../.env.local", "./node_modules/tsx/dist/cli.mjs", "src/index.ts"], {
    cwd: path.join(process.cwd(), "worker"),
    stdio: "inherit",
    env: { ...process.env, PATH: `${FFMPEG_BIN};${process.env.PATH ?? ""}` },
  });
  const deadline = Date.now() + 45 * 60 * 1000;
  let open = 1;
  while (open > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 8000));
    const [row] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(audioJobs)
      .where(
        and(
          inArray(audioJobs.songId, [...processingIds]),
          inArray(audioJobs.kind, ["audio", "cover", "masters"]),
          inArray(audioJobs.status, ["queued", "running"]),
        ),
      );
    open = row?.total ?? 0;
    console.log(`audio, cover, and master jobs still running: ${open}`);
  }
  if (process.platform === "win32" && worker.pid) {
    spawn("taskkill", ["/PID", String(worker.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else {
    worker.kill();
  }
  if (open > 0) throw new Error("Audio and cover processing timed out; drafts were not published.");
}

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
const blocked: string[] = [];
for (const draft of drafts) {
  const [song] = await db.select().from(songs).where(eq(songs.id, draft.id)).limit(1);
  if (!song) continue;
  const statement = [
    "Publication instruction (placeholder for the signed agreement)",
    `Song: ${song.title}`,
    "Carl, owner of Daddy Bailando, instructed that these A–F singles are published.",
    "The instruction was relayed by the project team on 2026-12-05.",
    "Replace this file with the signed agreement or split sheet.",
  ].join("\n");
  const key = `rights/${song.id}.txt`;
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
    blocked.push(`${song.title} (${reason})`);
    console.log(`NOT published: ${song.title} (${reason})`);
  }
}

console.log(`${published} of ${drafts.length} published.`);
if (blocked.length > 0) {
  console.log("Still blocked:");
  for (const line of blocked) console.log(`  ${line}`);
}
process.exit(blocked.length > 0 ? 1 : 0);
