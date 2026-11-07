import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { writeAudit } from "../src/lib/data/songs-admin";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, collectionSongs, collections, orderItems, playlistItems, songs } from "../src/lib/db/schema";
import { COVER_WIDTHS } from "../src/lib/media";
import { deleteObject, putObject } from "../src/lib/storage/r2";

/**
 * Carl, 2026-11-07 (FR-ADM-07). Puts the two albums in his order, points Caribbean Sunrise at the
 * album cover he supplied, and leaves Bailando 27 on the placeholder until that cover arrives.
 * A track is included only when the stored title matches aside from capital letters.
 * Usage: node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/apply-album-update.ts
 */

const BAILANDO_SLUG = "bailando-27-daddy-bailando-2026";
const CARIBBEAN_SLUG = "caribbean-sunrise-18-sunrise-hits-2026";
const SINGLES_SLUG = "singles";
const BAILANDO_TITLE = "Bailando 27";
const CARIBBEAN_TITLE = "Caribbean Sunrise Hits 1";
const SINGLES_TITLE = "Singles";
const COVER_FILE = path.join(
  "C:\\Users\\USER\\daddy-audio\\cover-review\\caribbean-sunrise-hits-1",
  "Cover Carribean Sunrise Hits 1",
  "Daddy Bailando - Caribbean Sunrise (18 Sunrise Hits).png",
);
const AUDIO_ROOT = path.join(
  "C:\\Users\\USER\\daddy-audio",
  "Daddy Bailando",
  "Daddy Bailando Streaming Portal",
  "Daddy Bailando Streaming Portal",
);

const BAILANDO: Array<{ position: number; title: string }> = [
  { position: 1, title: "Dynamite in My Shoes (Radio Edit)" },
  { position: 2, title: "This Is Love (Vocal Mix)" },
  { position: 3, title: "My China Lady (Disco Fox Edition)" },
  { position: 4, title: "Come and Dance with Me (Love in Bloom Edit)" },
  { position: 5, title: "Halloween Is Love (Moonlight Dance Edit)" },
  { position: 6, title: "Let's Dance Reggae (Reggae Edit)" },
  { position: 7, title: "I Cry for You (Two Hearts Apart Edit I)" },
  { position: 8, title: "This Is Love (Smooth Reggae Mix)" },
  { position: 9, title: "I Can Dance (Radio Edit)" },
  { position: 10, title: "Come and Dance with Me (Tender Moments Edit)" },
  { position: 11, title: "Hollywood" },
  { position: 12, title: "High in the Sky (Tropical Dance Mix)" },
  { position: 13, title: "Halloween Is Love (Spooky Dance Edit)" },
  { position: 14, title: "I Cry for You (Heartbeat Letter Edit)" },
];

const CARIBBEAN: Array<{ position: number; title: string }> = [
  { position: 1, title: "Amaretto (Dancefloor Edit)" },
  { position: 2, title: "Amore Mio (Sweet Reggae Edit)" },
  { position: 3, title: "Aruba Sunshine (Tropical Beach Edition)" },
  { position: 4, title: "Baby Happy Together (Sunlight Horizon Mix)" },
  { position: 5, title: "Busy Busy Bee" },
  { position: 6, title: "Bäng Bäng Boom Boom (Bass Reactor Edit)" },
  { position: 7, title: "Give me back my heart (Midnight Romance)" },
  { position: 8, title: "Chica Chica Dance" },
  { position: 9, title: "Beautiful Sunrise (Happy Day Edit)" },
  { position: 10, title: "The Blem Blem Song" },
  { position: 11, title: "Bye Bye Sibirien (Snow to Reggae Edit)" },
  { position: 12, title: "Caribbean Dance (Sun-Kissed Version)" },
  { position: 13, title: "Chapeau My Love (Forever Young Edit)" },
  { position: 14, title: "Cindy my Love" },
  { position: 15, title: "Calypso Lady (Sunny Beach Edition)" },
  { position: 16, title: "Daddy Bailando (Caribbean Dance Party Hit)" },
  { position: 17, title: "Cool and Easy (Sunshine Mix)" },
  { position: 18, title: "Honey, This Is My Song for You" },
  { position: 19, title: "Ding ding dong, this is my song (Neuaufnahme 27)" },
];

/** Album tracks whose stored title did not match. They stay out of Singles. Re-runs must keep them out. */
const NOT_A_SINGLE = new Set(
  [
    "My China Lady (Discofox Edition)",
    "Let’s Dance, Reggae (Reggae Edit)",
    "Let's Dance, Reggae (Reggae Edit)",
    "I Cry for You (Two Hearts Apart Edit)",
    "Halloween is love(Spooky Dance Edit)",
    "Ding ding dong, this is my song (Neuafnahme 27)",
  ].map(fold),
);

const ACTOR = { email: "catalogue-import" };
const db = requireDb();

function fold(value: string): string {
  return value.toLocaleLowerCase("en").replaceAll("’", "'").replace(/\s+/g, " ").trim();
}

type SongHit = { id: string; title: string; slug: string; coverKey: string | null; status: string };

function matchTitle(all: SongHit[], title: string): { song: SongHit | null; reason: string } {
  const want = fold(title);
  const hits = all.filter((song) => fold(song.title) === want);
  if (hits.length === 1) return { song: hits[0] ?? null, reason: "matched" };
  if (hits.length > 1) return { song: null, reason: "more than one song has this title" };
  return { song: null, reason: "no song with this exact title" };
}

async function localImage(title: string): Promise<string | null> {
  const dirs = await readdir(AUDIO_ROOT, { withFileTypes: true });
  const dir = dirs.find((entry) => entry.isDirectory() && fold(entry.name) === fold(title));
  if (!dir) return null;
  const files = await readdir(path.join(AUDIO_ROOT, dir.name));
  const image = files.find((name) => !name.startsWith("._") && /\.(png|jpe?g|webp|avif)$/i.test(name));
  return image ? `${dir.name}\\${image}` : null;
}

async function clearCoverFiles(songId: string): Promise<void> {
  const pub = COVER_WIDTHS.flatMap((width) => [`covers/${songId}-${width}.avif`, `covers/${songId}-${width}.webp`]);
  pub.push(`covers/${songId}-og.jpg`);
  for (const key of pub) await deleteObject("public", key).catch(() => undefined);
  await deleteObject("private", `covers-private/${songId}.jpg`).catch(() => undefined);
}

const all = await db
  .select({
    id: songs.id,
    title: songs.title,
    slug: songs.slug,
    coverKey: songs.coverKey,
    status: songs.status,
    originalKey: songs.originalKey,
    streamKey: songs.streamKey,
    previewKey: songs.previewKey,
    peaksKey: songs.peaksKey,
    masterKeys: songs.masterKeys,
  })
  .from(songs)
  .orderBy(asc(songs.title));

const removed = all.filter((song) => /ay no digas/i.test(song.title));
for (const song of removed) {
  const [orders] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(orderItems)
    .where(eq(orderItems.songId, song.id));
  await db.delete(playlistItems).where(eq(playlistItems.songId, song.id));
  await db.delete(collectionSongs).where(eq(collectionSongs.songId, song.id));
  const keys = [song.originalKey, song.streamKey, song.previewKey, song.peaksKey, ...Object.values(song.masterKeys)].filter(
    (key): key is string => Boolean(key),
  );
  for (const key of keys) await deleteObject("private", key).catch(() => undefined);
  await clearCoverFiles(song.id);
  await db
    .update(songs)
    .set({ originalKey: null, streamKey: null, previewKey: null, peaksKey: null, masterKeys: {}, coverKey: null, status: "draft" })
    .where(eq(songs.id, song.id));
  await writeAudit(db, ACTOR, "song.removed_ay_no_digas", song.id, { orders: orders?.total ?? 0 });
  console.log(`REMOVED ${song.title} (orders: ${orders?.total ?? 0})`);
}
if (removed.length === 0) console.log("Ay No Digas is not in the database.");

function pair(list: Array<{ position: number; title: string }>) {
  return list.map((track) => ({ ...track, ...matchTitle(all, track.title) }));
}

const bailandoTracks = pair(BAILANDO);
const caribbeanTracks = pair(CARIBBEAN);

async function collectionBySlug(slug: string) {
  const [row] = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  return row ?? null;
}

const bailando = await collectionBySlug(BAILANDO_SLUG);
const caribbean = await collectionBySlug(CARIBBEAN_SLUG);
if (!bailando || !caribbean) throw new Error("The two album collections are not in the database.");

await db.update(collections).set({ title: BAILANDO_TITLE, description: null, coverKey: null }).where(eq(collections.id, bailando.id));
await db.update(collections).set({ title: CARIBBEAN_TITLE, description: null }).where(eq(collections.id, caribbean.id));

async function replaceTracks(collectionId: string, tracks: Array<{ position: number; song: SongHit | null }>) {
  await db.delete(collectionSongs).where(eq(collectionSongs.collectionId, collectionId));
  for (const track of tracks) {
    if (!track.song) continue;
    await db.insert(collectionSongs).values({ collectionId, songId: track.song.id, position: track.position });
  }
}

await replaceTracks(bailando.id, bailandoTracks);
await replaceTracks(caribbean.id, caribbeanTracks);

const onAlbum = new Set(
  [...bailandoTracks, ...caribbeanTracks].flatMap((track) => (track.song ? [track.song.id] : [])),
);
const singleSongs = all
  .filter((song) => song.status === "published" && song.coverKey && !onAlbum.has(song.id) && !NOT_A_SINGLE.has(fold(song.title)))
  .sort((a, b) => a.title.localeCompare(b.title, "en"));

const [existingSingles] = await db.select().from(collections).where(eq(collections.slug, SINGLES_SLUG)).limit(1);
const singlesId =
  existingSingles?.id ??
  (
    await db
      .insert(collections)
      .values({ title: SINGLES_TITLE, slug: SINGLES_SLUG, description: null, coverKey: singleSongs[0]?.coverKey ?? null })
      .returning({ id: collections.id })
  )[0]?.id;
if (!singlesId) throw new Error("Could not save the Singles collection.");
await db
  .update(collections)
  .set({ title: SINGLES_TITLE, description: null, coverKey: singleSongs[0]?.coverKey ?? null })
  .where(eq(collections.id, singlesId));
await replaceTracks(
  singlesId,
  singleSongs.map((song, index) => ({ position: index + 1, song })),
);

const bailandoIds = bailandoTracks.flatMap((track) => (track.song ? [track.song.id] : []));
for (const id of bailandoIds) {
  await db.update(songs).set({ coverKey: null }).where(eq(songs.id, id));
  await clearCoverFiles(id);
  const [pending] = await db
    .select({ id: audioJobs.id })
    .from(audioJobs)
    .where(and(eq(audioJobs.songId, id), eq(audioJobs.kind, "masters"), inArray(audioJobs.status, ["queued", "running"])))
    .limit(1);
  if (!pending) await db.insert(audioJobs).values({ songId: id, kind: "masters", status: "queued" });
}

let coverKey = "";
try {
  const bytes = await readFile(COVER_FILE);
  coverKey = "imports/catalogue-1/album-caribbean-sunrise-hits-1.png";
  await putObject("private", coverKey, bytes, "image/png");
  console.log(`Uploaded album cover ${COVER_FILE}`);
} catch (error) {
  console.log(`Caribbean album cover was not uploaded: ${error instanceof Error ? error.message : "missing file"}`);
}

const caribbeanIds = caribbeanTracks.flatMap((track) => (track.song ? [track.song.id] : []));
if (coverKey) {
  for (const id of caribbeanIds) {
    const [pending] = await db
      .select({ id: audioJobs.id })
      .from(audioJobs)
      .where(and(eq(audioJobs.songId, id), eq(audioJobs.kind, "cover"), inArray(audioJobs.status, ["queued", "running"])))
      .limit(1);
    if (!pending) await db.insert(audioJobs).values({ songId: id, kind: "cover", status: "queued", payload: coverKey });
  }
}

await writeAudit(db, ACTOR, "catalogue.albums", null, {
  bailando: bailandoTracks.filter((track) => track.song).length,
  caribbean: caribbeanTracks.filter((track) => track.song).length,
  singles: singleSongs.length,
  removed: removed.length,
});

function printList(heading: string, tracks: Array<{ position: number; title: string; song: SongHit | null; reason: string }>) {
  console.log(`\n${heading}`);
  for (const track of tracks) {
    console.log(
      track.song
        ? `  ${track.position}. MATCH ${track.title} -> ${track.song.title}`
        : `  ${track.position}. UNMATCHED ${track.title} (${track.reason})`,
    );
  }
}
printList("BAILANDO 27", bailandoTracks);
printList("CARIBBEAN SUNRISE HITS 1", caribbeanTracks);
console.log("\nSINGLES (existing songs that already have their own cover and are not on either album)");
for (const song of singleSongs) {
  const file = await localImage(song.title);
  console.log(`  ${song.title} | cover=${song.coverKey} | file=${file ?? "no file next to the audio"}`);
}
console.log("\nLEFT OFF BOTH ALBUMS AND SINGLES");
for (const song of all.filter((item) => !onAlbum.has(item.id) && NOT_A_SINGLE.has(fold(item.title)))) {
  console.log(`  ${song.status} ${song.title}`);
}

const watched = [...bailandoIds, ...caribbeanIds];
if (watched.length > 0) {
  const worker = spawn(
    process.execPath,
    ["--env-file=../.env.local", "./node_modules/tsx/dist/cli.mjs", "src/index.ts"],
    { cwd: path.join(process.cwd(), "worker"), stdio: "inherit", env: process.env },
  );
  const deadline = Date.now() + 40 * 60 * 1000;
  let open = 1;
  while (open > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const [row] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(audioJobs)
      .where(and(inArray(audioJobs.songId, watched), inArray(audioJobs.status, ["queued", "running"])));
    open = row?.total ?? 0;
    console.log(`jobs still running: ${open}`);
  }
  worker.kill();
}

if (caribbeanIds[0]) {
  const [first] = await db.select({ coverKey: songs.coverKey }).from(songs).where(eq(songs.id, caribbeanIds[0])).limit(1);
  if (first?.coverKey?.startsWith("covers/")) {
    await db.update(collections).set({ coverKey: first.coverKey }).where(eq(collections.id, caribbean.id));
    console.log(`Caribbean collection cover = ${first.coverKey}`);
  }
}

const failed = await db
  .select({ title: songs.title, kind: audioJobs.kind, error: audioJobs.error })
  .from(audioJobs)
  .innerJoin(songs, eq(songs.id, audioJobs.songId))
  .where(and(inArray(audioJobs.songId, watched), eq(audioJobs.status, "failed")))
  .orderBy(desc(audioJobs.createdAt))
  .limit(30);
if (failed.length > 0) {
  console.log("\nFAILED JOBS");
  for (const job of failed) console.log(`  ${job.kind} ${job.title}: ${job.error ?? ""}`);
}

const [stillOpen] = watched.length
  ? await db
      .select({ total: sql<number>`count(*)::int` })
      .from(audioJobs)
      .where(and(inArray(audioJobs.songId, watched), inArray(audioJobs.status, ["queued", "running"])))
  : [{ total: 0 }];
process.exit((stillOpen?.total ?? 0) > 0 ? 1 : 0);
