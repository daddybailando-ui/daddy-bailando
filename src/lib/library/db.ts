import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { SINGLES_COLLECTION_SLUG, singlesCatalogueCondition } from "@/lib/catalogue/singles";
import type { Db } from "@/lib/db/client";
import { collectionSongs, collections, songs } from "@/lib/db/schema";
import { queryRows } from "@/lib/db/query";
import { buyableFormats } from "@/lib/shop/album-formats";
import { SINGLE_PRICE_CENTS } from "@/lib/shop/prices";
import type { SongSummary } from "@/lib/types";
import { fold, tokenize } from "./match";
import type { LibraryFacets, LibraryPage, LibraryQuery } from "./params";

const releaseDate = sql`coalesce(${songs.releaseAt}, ${songs.createdAt})`;
const releaseYear = sql<number>`extract(year from ${releaseDate})::int`;
// Drizzle leaves the table name off columns in single-table selects, which would point at the inner
// table inside a subquery. The outer id is written out in full.
const outerId = sql.raw('"songs"."id"');
const plays30 = sql<number>`(select count(*)::int from play_events p where p.song_id = ${outerId} and p.created_at > now() - interval '30 days')`;
const versionCount = sql<number>`(1 + (select count(*)::int from songs v where v.parent_song_id = ${outerId} and v.status = 'published'))`;

/**
 * Text search over title, style and lyrics (FR-LIB-02). Words match as prefixes through the full-text
 * index; the trigram index catches typos such as "regae".
 */
function textCondition(q: string): { where: SQL; rank: SQL } | null {
  const tokens = tokenize(q, { keepAccents: true });
  if (tokens.length === 0) return null;
  const tsQuery = sql`to_tsquery('simple', ${tokens.map((token) => `${token}:*`).join(" & ")})`;
  const where = sql`(
    ${songs.searchVector} @@ ${tsQuery}
    or similarity(${songs.title}, ${q}) > 0.25
    or word_similarity(${q}, ${songs.title}) > 0.45
    or word_similarity(${q}, ${songs.style}) > 0.5
  )`;
  const rank = sql`(ts_rank(${songs.searchVector}, ${tsQuery}) * 2 + greatest(similarity(${songs.title}, ${q}), word_similarity(${q}, ${songs.title})))`;
  return { where, rank };
}

function conditions(query: LibraryQuery): { where: SQL; rank: SQL | null } {
  const parts: SQL[] = [eq(songs.status, "published")];

  // Versions of a single stay singles. Album tracks stay out of this list even when all versions is on.
  if (!query.allVersions) parts.push(sql`${songs.parentSongId} is null`);

  const text = textCondition(query.q);
  if (text) parts.push(text.where);

  if (query.style.length > 0) {
    parts.push(inArray(sql`lower(${songs.style})`, query.style.map((value) => value.toLowerCase())));
  }
  if (query.mood.length > 0) {
    parts.push(inArray(sql`lower(${songs.mood})`, query.mood.map((value) => value.toLowerCase())));
  }
  if (query.language.length > 0) parts.push(inArray(songs.language, query.language));
  if (query.year.length > 0) parts.push(inArray(releaseYear, query.year));

  if (query.available.length > 0) {
    const kinds = query.available.map((kind): SQL => {
      if (kind === "stream") return sql`(${songs.streamKey} is not null or ${songs.previewKey} is not null)`;
      if (kind === "download") return sql`${songs.masterKeys} ?| array['m4a','mp3','wav']::text[]`;
      return sql`${songs.cdPriceCents} is not null`;
    });
    const either = or(...kinds);
    if (either) parts.push(either);
  }

  // The stored role decides the list. An album address does not pour its tracks in.
  parts.push(singlesCatalogueCondition());
  if (query.collection === SINGLES_COLLECTION_SLUG) {
    parts.push(
      sql`${outerId} in (select cs.song_id from ${collectionSongs} cs join ${collections} c on c.id = cs.collection_id where c.slug = ${SINGLES_COLLECTION_SLUG})`,
    );
  }

  return { where: and(...parts) ?? sql`true`, rank: text?.rank ?? null };
}

function orderBy(query: LibraryQuery, rank: SQL | null): SQL[] {
  const newest = sql`${releaseDate} desc`;
  const title = sql`lower(${songs.title}) asc`;
  const tie = sql`${songs.id} asc`;
  switch (query.sort) {
    case "relevance":
      return rank ? [sql`${rank} desc`, newest, title, tie] : [newest, title, tie];
    case "oldest":
      return [sql`${releaseDate} asc`, title, tie];
    case "title":
      return [title, tie];
    case "popular":
      return [sql`${plays30} desc`, newest, title, tie];
    default:
      return [newest, title, tie];
  }
}

type Row = {
  id: string;
  slug: string;
  catalogueId: string;
  title: string;
  style: string;
  mood: string | null;
  language: string;
  year: number;
  lengthSeconds: number;
  coverKey: string | null;
  priceCents: number;
  formats: string[];
  masterKeys: Record<string, string>;
  originalKey: string | null;
  versionLabel: string | null;
  versionCount: number;
  releaseAt: Date | string | null;
  upcoming: boolean;
};

export function toSummary(row: Row): SongSummary {
  return {
    id: row.id,
    slug: row.slug,
    catalogueId: row.catalogueId,
    title: row.title,
    style: row.style,
    mood: row.mood,
    language: row.language,
    year: row.year,
    lengthSeconds: row.lengthSeconds,
    coverKey: row.coverKey,
    priceCents: SINGLE_PRICE_CENTS,
    formats: buyableFormats(row.formats, row.masterKeys, row.originalKey),
    versionLabel: row.versionLabel,
    versionCount: row.versionCount,
    releaseAt: row.releaseAt ? new Date(row.releaseAt).toISOString() : null,
    upcoming: row.upcoming,
  };
}

/** The columns every song card needs. Shared with the other public queries. */
export const summaryColumns = {
  id: songs.id,
  slug: songs.slug,
  catalogueId: songs.catalogueId,
  title: songs.title,
  style: songs.style,
  mood: songs.mood,
  language: songs.language,
  year: releaseYear,
  lengthSeconds: songs.lengthSeconds,
  coverKey: songs.coverKey,
  priceCents: songs.priceCents,
  formats: songs.formats,
  masterKeys: songs.masterKeys,
  originalKey: songs.originalKey,
  versionLabel: songs.versionLabel,
  versionCount,
  releaseAt: songs.releaseAt,
  upcoming: sql<boolean>`(${songs.releaseAt} is not null and ${songs.releaseAt} > now())`,
};

export async function searchSongsDb(
  db: Db,
  query: LibraryQuery,
  page: { limit: number; offset: number },
): Promise<LibraryPage> {
  const { where, rank } = conditions(query);
  const [rows, counted] = await Promise.all([
    db
      .select(summaryColumns)
      .from(songs)
      .where(where)
      .orderBy(...orderBy(query, rank))
      .limit(page.limit)
      .offset(page.offset),
    db.select({ total: sql<number>`count(*)::int` }).from(songs).where(where),
  ]);
  const total = counted[0]?.total ?? 0;
  const next = page.offset + rows.length;
  return { songs: rows.map(toSummary), total, nextCursor: next < total ? next : null };
}

export async function facetsFromDb(db: Db): Promise<LibraryFacets> {
  const live = and(eq(songs.status, "published"), sql`${songs.parentSongId} is null`, singlesCatalogueCondition());
  const [totals, styles, moods, languages, years, sets] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(songs).where(live),
    db.selectDistinct({ value: songs.style }).from(songs).where(live),
    db.selectDistinct({ value: songs.mood }).from(songs).where(live),
    db.selectDistinct({ value: songs.language }).from(songs).where(live),
    db.selectDistinct({ value: releaseYear }).from(songs).where(live),
    queryRows<{ slug: string; title: string }>(
      db,
      sql`select c.slug, c.title from collections c where c.slug <> ${SINGLES_COLLECTION_SLUG} and exists (select 1 from collection_songs cs join songs s on s.id = cs.song_id where cs.collection_id = c.id and s.status = 'published') order by c.title`,
    ),
  ]);
  const text = (rows: Array<{ value: string | null }>) =>
    rows
      .map((row) => row.value)
      .filter((value): value is string => Boolean(value))
      .sort((a, b) => fold(a).localeCompare(fold(b)));
  return {
    total: totals[0]?.total ?? 0,
    styles: text(styles),
    moods: text(moods),
    languages: text(languages),
    years: years.map((row) => row.value).sort((a, b) => b - a),
    collections: sets,
  };
}
