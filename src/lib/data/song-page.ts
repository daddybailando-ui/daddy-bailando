import { and, asc, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { getDb, type Db } from "@/lib/db/client";
import { platformLinks, shortLinks, songCredits, songs } from "@/lib/db/schema";
import { singlesCatalogueCondition } from "@/lib/catalogue/singles";
import { summaryColumns, toSummary } from "@/lib/library/db";
import { searchMemory } from "@/lib/library/memory";
import { parseLibraryQuery } from "@/lib/library/params";
import { SAMPLE_UPCOMING, sampleSongDetail } from "@/lib/sample-data";
import type { SongDetail, SongSummary } from "@/lib/types";
import { samples } from "./songs-public";

/**
 * What a song address leads to (FR-SONG-14): a page, a not-available page for a song that exists but
 * is not published, or a redirect to the library when the song has been removed.
 */
export type SongLookup =
  | { kind: "found"; song: SongDetail }
  | { kind: "unavailable" }
  | { kind: "removed" };

export const RELATED_COUNT = 6;

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/;

/** Sample address that stands for a song that exists but is not published (FR-SONG-14). */
export const SAMPLE_UNPUBLISHED_SLUG = "sample-unpublished";

function sampleLookup(slug: string): SongLookup {
  if (slug === SAMPLE_UNPUBLISHED_SLUG) return { kind: "unavailable" };
  const found = [...samples(), SAMPLE_UPCOMING].find((song) => song.slug === slug);
  return found ? { kind: "found", song: sampleSongDetail(found) } : { kind: "removed" };
}

async function versionsOf(db: Db, rootId: string): Promise<Array<{ slug: string; versionLabel: string | null }>> {
  const rows = await db
    .select({ id: songs.id, slug: songs.slug, versionLabel: songs.versionLabel })
    .from(songs)
    .where(and(eq(songs.status, "published"), or(eq(songs.id, rootId), eq(songs.parentSongId, rootId))))
    .orderBy(sql`(${songs.id} = ${rootId}) desc`, asc(songs.createdAt));
  return rows.map((row) => ({ slug: row.slug, versionLabel: row.versionLabel }));
}

export async function lookupSongDb(db: Db, slug: string): Promise<SongLookup> {
  const [row] = await db.select().from(songs).where(eq(songs.slug, slug)).limit(1);
  if (!row) return { kind: "removed" };
  if (row.status !== "published") return { kind: "unavailable" };

  const rootId = row.parentSongId ?? row.id;
  const [credits, links, short, versions] = await Promise.all([
    db.select().from(songCredits).where(eq(songCredits.songId, row.id)).orderBy(asc(songCredits.position)),
    db.select().from(platformLinks).where(eq(platformLinks.songId, row.id)),
    db.select({ code: shortLinks.code }).from(shortLinks).where(eq(shortLinks.songId, row.id)).limit(1),
    versionsOf(db, rootId),
  ]);

  const releaseDate = row.releaseAt ?? row.createdAt;
  const summary = toSummary({
    id: row.id,
    slug: row.slug,
    catalogueId: row.catalogueId,
    title: row.title,
    style: row.style,
    mood: row.mood,
    language: row.language,
    year: releaseDate.getUTCFullYear(),
    lengthSeconds: row.lengthSeconds,
    coverKey: row.coverKey,
    priceCents: row.priceCents,
    formats: row.formats,
    masterKeys: row.masterKeys,
    originalKey: row.originalKey,
    versionLabel: row.versionLabel,
    versionCount: Math.max(1, versions.length),
    releaseAt: row.releaseAt,
    upcoming: row.releaseAt !== null && row.releaseAt.getTime() > Date.now(),
  });

  return {
    kind: "found",
    song: {
      ...summary,
      story: row.story,
      lyrics: row.lyrics,
      productionType: row.productionType,
      isrc: row.isrc,
      rightsHolder: row.rightsHolder ?? "Daddy Bailando",
      credits: credits.map((credit) => ({ role: credit.role, name: credit.name })),
      cdPriceCents: row.cdPriceCents,
      platformLinks: links.map((link) => ({ platform: link.platform, url: link.url })),
      shortCode: short[0]?.code ?? null,
      youtubeId: row.youtubeId,
      parentSongId: row.parentSongId,
      versions,
    },
  };
}

/** Loads a song by the address slug. The slug is checked before it reaches the database. */
export async function getSongPage(slug: string): Promise<SongLookup> {
  if (!SLUG.test(slug)) return { kind: "removed" };
  const db = getDb();
  return db ? lookupSongDb(db, slug) : sampleLookup(slug);
}

/** Six songs of the same style or collection, never the song itself or its versions (FR-SONG-10). */
export async function getRelatedSongs(song: SongDetail): Promise<SongSummary[]> {
  const db = getDb();
  if (db) return relatedSongsDb(db, song);
  const page = searchMemory(samples(), parseLibraryQuery({ style: song.style }), {
    limit: RELATED_COUNT + 1,
    offset: 0,
  });
  return page.songs.filter((candidate) => candidate.id !== song.id).slice(0, RELATED_COUNT);
}

export async function relatedSongsDb(db: Db, song: Pick<SongDetail, "id" | "parentSongId" | "style">): Promise<SongSummary[]> {
  const rootId = song.parentSongId ?? song.id;
  // Drizzle leaves the table name off columns in single-table selects (see library/db.ts).
  const outerId = sql.raw('"songs"."id"');
  const sameCollection = sql`${outerId} in (select cs.song_id from collection_songs cs where cs.collection_id in (select c2.collection_id from collection_songs c2 where c2.song_id = ${rootId}))`;
  const rows = await db
    .select(summaryColumns)
    .from(songs)
    .where(
      and(
        eq(songs.status, "published"),
        singlesCatalogueCondition(),
        isNull(songs.parentSongId),
        ne(songs.id, rootId),
        ne(songs.id, song.id),
        or(sql`lower(${songs.style}) = ${song.style.toLowerCase()}`, sameCollection),
      ),
    )
    .orderBy(sql`(case when ${sameCollection} then 0 else 1 end)`, desc(sql`coalesce(${songs.releaseAt}, ${songs.createdAt})`))
    .limit(RELATED_COUNT);
  return rows.map(toSummary);
}
