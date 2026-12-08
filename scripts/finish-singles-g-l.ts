import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { SINGLES_COLLECTION_SLUG } from "../src/lib/catalogue/singles";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, collectionSongs, collections, orderItems, songs } from "../src/lib/db/schema";
import { putObject } from "../src/lib/storage/r2";

/**
 * Finishes G–L import cleanup (FR-LIB-01, FR-SONG-09, decision 65): hide the extra
 * La Macarena row, re-queue the cropped Love Countdown cover, free stuck jobs.
 */
const DUPLICATE_MACARENA_ID = "bad9b939-cbd1-410b-ac5b-d1c4734b4250";
const LOVE_COUNTDOWN_97_ID = "f237c3d3-5082-440f-8b21-a2e9a9a9d9a9";
const CROPPED_COVER = "C:\\Users\\USER\\daddy-audio\\incoming\\singles-g-l\\Love Countdown (97 Revival Edit).png";
const COVER_KEY = `imports/singles-g-l/cover-${LOVE_COUNTDOWN_97_ID}.png`;

const db = requireDb();

const [duplicate] = await db.select().from(songs).where(eq(songs.id, DUPLICATE_MACARENA_ID)).limit(1);
if (!duplicate) throw new Error("duplicate La Macarena row missing");
const albums = await db
  .select({ slug: collections.slug, title: collections.title })
  .from(collectionSongs)
  .innerJoin(collections, eq(collections.id, collectionSongs.collectionId))
  .where(eq(collectionSongs.songId, DUPLICATE_MACARENA_ID));
const [sold] = await db
  .select({ id: orderItems.id })
  .from(orderItems)
  .where(eq(orderItems.songId, DUPLICATE_MACARENA_ID))
  .limit(1);
console.log(
  `duplicate La Macarena on ${albums.map((row) => row.slug).join(", ") || "no collection"}; orders: ${sold ? "yes" : "none"}`,
);

const [singles] = await db
  .select({ id: collections.id })
  .from(collections)
  .where(eq(collections.slug, SINGLES_COLLECTION_SLUG))
  .limit(1);
if (singles) {
  await db
    .delete(collectionSongs)
    .where(and(eq(collectionSongs.collectionId, singles.id), eq(collectionSongs.songId, DUPLICATE_MACARENA_ID)));
}
await db
  .update(songs)
  .set({ catalogueRole: "album_track", updatedAt: new Date() })
  .where(eq(songs.id, DUPLICATE_MACARENA_ID));
console.log("duplicate La Macarena kept on its album, hidden from /songs");

await putObject("private", COVER_KEY, await readFile(CROPPED_COVER), "image/png");
const coverJobs = await db
  .select({ id: audioJobs.id, status: audioJobs.status })
  .from(audioJobs)
  .where(and(eq(audioJobs.songId, LOVE_COUNTDOWN_97_ID), eq(audioJobs.kind, "cover")));
const queuedCover = coverJobs.find((job) => job.status === "queued" || job.status === "running");
if (queuedCover) {
  await db
    .update(audioJobs)
    .set({ payload: COVER_KEY, status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
    .where(eq(audioJobs.id, queuedCover.id));
  console.log(`Love Countdown cover job reset with square PNG (${queuedCover.id})`);
} else {
  await db.insert(audioJobs).values({ songId: LOVE_COUNTDOWN_97_ID, kind: "cover", payload: COVER_KEY });
  console.log("Love Countdown cover job queued with square PNG");
}

const stuck = await db
  .update(audioJobs)
  .set({ status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
  .where(eq(audioJobs.status, "running"))
  .returning({ id: audioJobs.id });
if (stuck.length > 0) console.log(`re-queued ${stuck.length} stuck running jobs`);

process.exit(0);
