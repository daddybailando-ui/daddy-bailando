import { eq, sql } from "drizzle-orm";
import { foldSongTitle } from "../src/lib/catalogue/audio-genre";
import { SINGLES_COLLECTION_SLUG } from "../src/lib/catalogue/singles";
import { requireDb } from "../src/lib/db/client";
import { collectionSongs, collections, songs } from "../src/lib/db/schema";
import { SINGLE_PRICE_CENTS } from "../src/lib/shop/prices";

/**
 * Stores the leftover A–F zip album-only recordings as singles so they appear on /songs
 * while remaining on their albums (FR-LIB-01, FR-SHOP-01, decision 80). Safe to run again.
 */
const TITLES = [
  "A Big Love (Dream with Me)",
  "Amore Mio (Sweet Reggae Edit)",
  "And Through the Storm",
  "Aruba Sunshine (Tropical Beach Edition)",
  "Baby Happy Together (Sunlight Horizon Mix)",
  "Beautiful Sunrise (Happy Day Edit)",
  "Bäng Bäng Boom Boom (Bass Reactor Edit)",
  "Cool and Easy (Sunshine Mix)",
];

const wanted = new Set(TITLES.map(foldSongTitle));
const db = requireDb();
const rows = (await db.select().from(songs)).filter((song) => wanted.has(foldSongTitle(song.title)));
const byTitle = new Map<string, typeof rows>();
for (const row of rows) {
  const key = foldSongTitle(row.title);
  const group = byTitle.get(key) ?? [];
  group.push(row);
  byTitle.set(key, group);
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

function pickRow(group: typeof rows) {
  const published = group.filter((song) => song.status === "published");
  const pool = published.length > 0 ? published : group;
  const singlesFirst = [...pool].sort((a, b) => {
    if (a.catalogueRole !== b.catalogueRole) return a.catalogueRole === "single" ? -1 : 1;
    if (Boolean(a.originalKey) !== Boolean(b.originalKey)) return a.originalKey ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
  return singlesFirst[0];
}

let promoted = 0;
for (const title of TITLES) {
  const group = byTitle.get(foldSongTitle(title)) ?? [];
  const chosen = pickRow(group);
  if (!chosen) {
    console.log(`missing: ${title}`);
    continue;
  }
  if (chosen.status !== "published") {
    console.log(`not published: ${chosen.title} (${chosen.status})`);
    continue;
  }
  await db
    .update(songs)
    .set({
      catalogueRole: "single",
      priceCents: SINGLE_PRICE_CENTS,
      formats: chosen.formats.length > 0 ? chosen.formats : ["m4a", "mp3"],
    })
    .where(eq(songs.id, chosen.id));
  if (singles) {
    position += 1;
    await db
      .insert(collectionSongs)
      .values({ collectionId: singles.id, songId: chosen.id, position })
      .onConflictDoUpdate({
        target: [collectionSongs.collectionId, collectionSongs.songId],
        set: { position, updatedAt: sql`now()` },
      });
  }
  promoted += 1;
  const extras = group.filter((row) => row.id !== chosen.id).map((row) => `${row.catalogueRole}:${row.slug}`);
  console.log(
    `single: ${chosen.title} [${chosen.slug}] original=${Boolean(chosen.originalKey)}${
      extras.length > 0 ? `; left as album rows: ${extras.join(", ")}` : ""
    }`,
  );
}
console.log(`${promoted} of ${TITLES.length} titles stored as singles.`);
process.exit(0);
