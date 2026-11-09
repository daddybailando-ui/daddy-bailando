import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { singlesCatalogueCondition } from "@/lib/catalogue/singles";
import { listAlbumsDb, type PublicAlbum } from "@/lib/data/collections";
import { getDb, type Db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { summaryColumns, toSummary } from "@/lib/library/db";
import { samplePlays } from "@/lib/library/memory";
import { SAMPLE_SONGS } from "@/lib/sample-data";
import type { SongSummary } from "@/lib/types";
import { samples } from "./songs-public";

export const LATEST_COUNT = 6;
export const POPULAR_COUNT = 6;
/** The popular block stays hidden until at least this many songs have plays (FR-HOME-09). */
export const POPULAR_MIN_SONGS = 20;

const releaseDate = sql`coalesce(${songs.releaseAt}, ${songs.createdAt})`;
/** A song that can be played and bought now: published, one entry per song, release date reached. */
const released = and(
  eq(songs.status, "published"),
  isNull(songs.parentSongId),
  sql`(${songs.releaseAt} is null or ${songs.releaseAt} <= now())`,
);

/**
 * The featured release (FR-HOME-05, FR-HOME-06): the song chosen in admin, or the newest published
 * song when none is chosen. Null when there are no songs yet.
 */
export async function featuredSongDb(db: Db): Promise<SongSummary | null> {
  const [row] = await db
    .select(summaryColumns)
    .from(songs)
    .where(released)
    .orderBy(desc(songs.featured), desc(releaseDate), desc(songs.id))
    .limit(1);
  return row ? toSummary(row) : null;
}

/** The newest releases (FR-HOME-08). The home list asks for singles only; the footer strip keeps every song. */
export async function latestSongsDb(db: Db, count = LATEST_COUNT, singlesOnly = false): Promise<SongSummary[]> {
  const rows = await db
    .select(summaryColumns)
    .from(songs)
    .where(singlesOnly ? and(released, singlesCatalogueCondition()) : released)
    .orderBy(desc(releaseDate), desc(songs.id))
    .limit(count);
  return rows.map(toSummary);
}

/** The most played songs of the last 30 days; empty until enough songs have plays (FR-HOME-09). */
export async function popularSongsDb(db: Db, count = POPULAR_COUNT, singlesOnly = false): Promise<SongSummary[]> {
  const outerId = sql.raw('"songs"."id"');
  const plays = sql<number>`(select count(*)::int from play_events p where p.song_id = ${outerId} and p.created_at > now() - interval '30 days')`;
  const played = sql`exists (select 1 from play_events p where p.song_id = ${outerId} and p.created_at > now() - interval '30 days')`;
  const scope = singlesOnly ? and(released, singlesCatalogueCondition(), played) : and(released, played);

  const [counted] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(songs)
    .where(scope);
  if ((counted?.total ?? 0) < POPULAR_MIN_SONGS) return [];

  const rows = await db
    .select(summaryColumns)
    .from(songs)
    .where(scope)
    .orderBy(desc(plays), desc(releaseDate), desc(songs.id))
    .limit(count);
  return rows.map(toSummary);
}

const LATEST_MEMO_MS = 60_000;
let latestMemo: { at: number; song: SongSummary | null } | null = null;

/**
 * The newest released song, for the strip above the footer. It is read on every page, so the
 * answer is kept for a minute instead of asking the database each time.
 */
export async function getLatestSong(): Promise<SongSummary | null> {
  if (latestMemo && Date.now() - latestMemo.at < LATEST_MEMO_MS) return latestMemo.song;
  const db = getDb();
  let song: SongSummary | null;
  try {
    song = db ? ((await latestSongsDb(db, 1))[0] ?? null) : (SAMPLE_SONGS[0] ?? null);
  } catch {
    // The strip is a courtesy: if the database is busy the page still renders without it.
    return latestMemo?.song ?? null;
  }
  latestMemo = { at: Date.now(), song };
  return song;
}

export type HomeSongs = {
  featured: SongSummary | null;
  latest: SongSummary[];
  popular: SongSummary[];
  albums: PublicAlbum[];
};

/** Everything the home page needs from the catalogue, in one go. */
export async function getHomeSongs(): Promise<HomeSongs> {
  const db = getDb();
  if (db) {
    const [featured, latest, popular, albums] = await Promise.all([
      featuredSongDb(db),
      latestSongsDb(db, LATEST_COUNT, true),
      popularSongsDb(db, POPULAR_COUNT, true),
      listAlbumsDb(db),
    ]);
    return { featured, latest, popular, albums };
  }

  // Sample mode (PRD section 18): the six sample songs lead; popularity is a stand-in over the catalogue.
  const catalogue = samples();
  const popular = [...catalogue]
    .sort((a, b) => samplePlays(b.id) - samplePlays(a.id) || a.id.localeCompare(b.id))
    .slice(0, POPULAR_COUNT);
  return {
    featured: SAMPLE_SONGS[0] ?? null,
    latest: SAMPLE_SONGS.slice(0, LATEST_COUNT),
    popular: catalogue.length >= POPULAR_MIN_SONGS ? popular : [],
    albums: [],
  };
}
