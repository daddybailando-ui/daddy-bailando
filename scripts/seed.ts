import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { plans, settings, shortLinks, songs } from "../src/lib/db/schema";
import { generateShortCode } from "../src/lib/data/slug";
import { SAMPLE_SONGS, generateSampleSongs } from "../src/lib/sample-data";

/**
 * Development seed (PRD section 18): six placeholder songs with generated fallback covers, sample
 * plans and default settings. Pass --many to add 500 generated songs for library tests (M4).
 * Sample songs are drafts-free published rows WITHOUT audio, so they are for interface work only.
 */
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed sample data in production.");
  process.exit(1);
}

const client = postgres(url, { max: 1, prepare: false });
const db = drizzle(client);

const list = process.argv.includes("--many") ? [...SAMPLE_SONGS, ...generateSampleSongs(500)] : SAMPLE_SONGS;

for (const song of list) {
  const [row] = await db
    .insert(songs)
    .values({
      slug: song.slug,
      catalogueId: song.catalogueId,
      title: song.title,
      style: song.style,
      mood: song.mood,
      language: song.language,
      lengthSeconds: song.lengthSeconds,
      priceCents: song.priceCents,
      formats: song.formats,
      status: "published",
      releaseAt: new Date(Date.UTC(song.year, 0, 1)),
      rightsConfirmed: true,
    })
    .onConflictDoNothing()
    .returning({ id: songs.id });
  if (row) await db.insert(shortLinks).values({ songId: row.id, code: generateShortCode() }).onConflictDoNothing();
}

await db
  .insert(plans)
  .values([
    {
      key: "free",
      name: "Free listener",
      priceMonthCents: 0,
      priceYearCents: 0,
      playlistLimit: 3,
      playlistSongLimit: 50,
      features: ["previews", "purchases", "licences", "playlists"],
    },
    {
      key: "all_access",
      name: "All-access",
      priceMonthCents: 499,
      priceYearCents: 4990,
      playlistLimit: null,
      playlistSongLimit: null,
      fullPlay: true,
      adFree: true,
      downloadDiscountPercent: 10,
      features: ["streaming", "unlimitedPlaylists", "earlyAccess", "discounts", "noAds"],
    },
  ])
  .onConflictDoNothing();

await db
  .insert(settings)
  .values([
    { key: "guest_full_play", value: false },
    { key: "preview_seconds", value: 30 },
    { key: "prices_include_vat", value: true },
  ])
  .onConflictDoNothing();

await client.end();
console.log(`Seeded ${list.length} songs, 2 plans and default settings.`);
