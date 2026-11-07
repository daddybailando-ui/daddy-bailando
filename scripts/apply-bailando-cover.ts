import { spawn } from "node:child_process";
import { copyFile, readFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { writeAudit } from "../src/lib/data/songs-admin";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, collectionSongs, collections, songs } from "../src/lib/db/schema";
import { putObject } from "../src/lib/storage/r2";

/**
 * Carl, 2026-11-07 (FR-ADM-07, DS-06). Puts the supplied Bailando 27 album cover on that album
 * and on every track already in it. The same worker pipeline makes the web sizes and the download art.
 * Usage: node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/apply-bailando-cover.ts
 */
const SOURCE = path.join(
  "C:\\Users\\USER\\.cursor\\projects\\c-Users-USER-daddy\\assets",
  "Cover_Vertrieb-6c52b705-4fa3-4d14-a94e-5d6924a904a2.jpg",
);
const KEPT = path.join("C:\\Users\\USER\\daddy-audio\\cover-review", "Bailando 27.jpg");
const STORAGE_KEY = "imports/catalogue-1/album-bailando-27.jpg";
const SLUG = "bailando-27-daddy-bailando-2026";

const db = requireDb();
await copyFile(SOURCE, KEPT);
await putObject("private", STORAGE_KEY, await readFile(KEPT), "image/jpeg");
console.log(`Uploaded ${KEPT}`);

const [album] = await db.select().from(collections).where(eq(collections.slug, SLUG)).limit(1);
if (!album) throw new Error("Bailando 27 is not in the database.");

const tracks = await db
  .select({ id: songs.id, title: songs.title, position: collectionSongs.position })
  .from(collectionSongs)
  .innerJoin(songs, eq(songs.id, collectionSongs.songId))
  .where(eq(collectionSongs.collectionId, album.id))
  .orderBy(asc(collectionSongs.position));

for (const track of tracks) {
  const [pending] = await db
    .select({ id: audioJobs.id })
    .from(audioJobs)
    .where(and(eq(audioJobs.songId, track.id), eq(audioJobs.kind, "cover"), inArray(audioJobs.status, ["queued", "running"])))
    .limit(1);
  if (!pending) await db.insert(audioJobs).values({ songId: track.id, kind: "cover", status: "queued", payload: STORAGE_KEY });
  console.log(`queued ${track.position}. ${track.title}`);
}

await writeAudit(db, { email: "catalogue-import" }, "catalogue.bailando-cover", album.id, {
  file: "Bailando 27.jpg",
  source: path.basename(SOURCE),
  tracks: tracks.length,
});

const ids = tracks.map((track) => track.id);
const worker = spawn(process.execPath, ["--env-file=../.env.local", "./node_modules/tsx/dist/cli.mjs", "src/index.ts"], {
  cwd: path.join(process.cwd(), "worker"),
  stdio: "inherit",
  env: process.env,
});
const deadline = Date.now() + 40 * 60 * 1000;
let open = 1;
while (open > 0 && Date.now() < deadline) {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(audioJobs)
    .where(and(inArray(audioJobs.songId, ids), inArray(audioJobs.status, ["queued", "running"])));
  open = row?.total ?? 0;
  console.log(`jobs still running: ${open}`);
}
worker.kill();

const [first] = ids[0] ? await db.select({ coverKey: songs.coverKey }).from(songs).where(eq(songs.id, ids[0])).limit(1) : [];
if (first?.coverKey?.startsWith("covers/")) {
  await db.update(collections).set({ coverKey: first.coverKey }).where(eq(collections.id, album.id));
  console.log(`Bailando 27 collection cover = ${first.coverKey}`);
}

const [still] = await db
  .select({ total: sql<number>`count(*)::int` })
  .from(audioJobs)
  .where(and(inArray(audioJobs.songId, ids), inArray(audioJobs.status, ["queued", "running"])));
process.exit((still?.total ?? 0) > 0 ? 1 : 0);
