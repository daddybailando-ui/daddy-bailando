import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq, ilike } from "drizzle-orm";
import { requireDb } from "../src/lib/db/client";
import { collectionSongs, collections, songs } from "../src/lib/db/schema";
import { queueProcessing } from "../src/lib/data/songs-admin";
import { putObject } from "../src/lib/storage/r2";

/**
 * Gives every track of an album the album's cover (decision 52). Tracks that already have a cover keep it.
 * Usage: tsx scripts/attach-album-covers.ts "<part of the collection title>=<image path>" [...]
 */
const pairs = process.argv.slice(2).filter((arg) => arg.includes("="));
if (pairs.length === 0) {
  console.error('Give at least one pair, for example "Bailando 27=C:\\covers\\bailando.jpg".');
  process.exit(1);
}

const db = requireDb();
const actor = { email: "catalogue-import" };

for (const pair of pairs) {
  const split = pair.lastIndexOf("=");
  const match = pair.slice(0, split).trim();
  const image = pair.slice(split + 1).trim();
  const [collection] = await db.select().from(collections).where(ilike(collections.title, `%${match}%`)).limit(1);
  if (!collection) {
    console.log(`No collection matches "${match}".`);
    continue;
  }
  const ext = path.extname(image).toLowerCase();
  const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const key = `imports/catalogue-1/album-${collection.slug}${ext}`;
  await putObject("private", key, await readFile(image), type);
  // The collection page uses the same source image once collections are built (FR-ADM-07).
  await db.update(collections).set({ coverKey: key }).where(eq(collections.id, collection.id));

  const tracks = await db
    .select({ id: songs.id, title: songs.title, coverKey: songs.coverKey })
    .from(collectionSongs)
    .innerJoin(songs, eq(songs.id, collectionSongs.songId))
    .where(and(eq(collectionSongs.collectionId, collection.id)))
    .orderBy(asc(collectionSongs.position));
  let queued = 0;
  for (const track of tracks) {
    if (track.coverKey) continue;
    await queueProcessing(db, actor, track.id, "cover", key);
    queued += 1;
  }
  console.log(`"${collection.title}": cover uploaded, ${queued} of ${tracks.length} tracks queued.`);
}
process.exit(0);
