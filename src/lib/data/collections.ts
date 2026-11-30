import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { isAlbumCollection, SINGLES_COLLECTION_SLUG } from "@/lib/catalogue/singles";
import { getDb, type Db } from "@/lib/db/client";
import { queryRows } from "@/lib/db/query";
import { collectionSongs, collections, songs } from "@/lib/db/schema";
import { summaryColumns, toSummary } from "@/lib/library/db";
import { SAMPLE_SONGS } from "@/lib/sample-data";
import type { SongFormat, SongSummary } from "@/lib/types";
import { writeAudit, type Actor } from "./songs-admin";
import { slugify } from "./slug";
import type { CollectionCreateInput, CollectionUpdateInput } from "@/lib/validation/collection";

const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/;
/** A collection cover is the cover of one of its songs, so the variants already exist (decision 53). */
const COVER_KEY = /^covers\/[0-9a-f-]{36}$/;

export type PublicCollection = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverKey: string | null;
  albumPurchaseAvailable: boolean;
  albumFormat: SongFormat | null;
  songs: SongSummary[];
};

export const SAMPLE_COLLECTION_SLUG = "sample-collection";

/**
 * Carl, 2026-11-07: the public name of this album is only the title. The page must not add a song count
 * in the heading, the line under it, or the description (FR-ADM-07).
 */
export const ALBUM_TITLE_WITHOUT_COUNT = "Caribbean Sunrise Hits 1";

export function collectionOmitsSongCount(title: string): boolean {
  return title === ALBUM_TITLE_WITHOUT_COUNT;
}

function sampleCollection(): PublicCollection {
  return {
    id: "sample-collection",
    slug: SAMPLE_COLLECTION_SLUG,
    title: "Sample collection",
    description: "Placeholder songs used while the site runs without a database.",
    coverKey: null,
    albumPurchaseAvailable: false,
    albumFormat: null,
    songs: SAMPLE_SONGS.slice(0, 6),
  };
}

/**
 * The album's own cover (FR-ADM-07). A missing cover stays empty, so another album's
 * artwork is not borrowed. The page then shows the generated title card (decision 48).
 */
export function collectionCover(coverKey: string | null): string | null {
  if (!coverKey || !COVER_KEY.test(coverKey)) return null;
  return coverKey;
}

/** Published, released songs of a collection in the order set in the admin (FR-ADM-07). */
export async function getCollectionDb(db: Db, slug: string): Promise<PublicCollection | null> {
  const [row] = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  if (!row) return null;
  const rows = await db
    .select({ ...summaryColumns, masterKeys: songs.masterKeys, status: songs.status })
    .from(collectionSongs)
    .innerJoin(songs, eq(songs.id, collectionSongs.songId))
    .where(eq(collectionSongs.collectionId, row.id))
    .orderBy(asc(collectionSongs.position), asc(songs.title));
  const publicRows = rows.filter((track) => track.status === "published");
  const now = Date.now();
  const albumFormat = (["m4a", "mp3", "wav"] as const).find(
    (format) =>
      rows.length > 0 &&
      rows.every(
        (track) =>
          track.status === "published" &&
          (track.releaseAt === null || track.releaseAt.getTime() <= now) &&
          track.formats.includes(format) &&
          Boolean(track.masterKeys[format]),
      ),
  ) ?? null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    coverKey: collectionCover(row.coverKey),
    albumPurchaseAvailable: isAlbumCollection(row.slug) && albumFormat !== null,
    albumFormat: isAlbumCollection(row.slug) ? albumFormat : null,
    songs: publicRows.map(toSummary),
  };
}

/** A collection page exists only when at least one of its songs is published. */
export async function getPublicCollection(slug: string): Promise<PublicCollection | null> {
  if (!SLUG.test(slug)) return null;
  const db = getDb();
  if (!db) return slug === SAMPLE_COLLECTION_SLUG ? sampleCollection() : null;
  const found = await getCollectionDb(db, slug);
  return found && found.songs.length > 0 ? found : null;
}

export type PublicAlbum = { slug: string; title: string; coverKey: string | null };

const SONG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AlbumRow = { slug: string; title: string; cover_key: string | null };

function toAlbum(row: AlbumRow): PublicAlbum {
  return {
    slug: row.slug,
    title: row.title,
    coverKey: collectionCover(row.cover_key),
  };
}

/** Albums with at least one published song. A search matches the album title or one of its tracks. */
export async function listAlbumsDb(db: Db, q = ""): Promise<PublicAlbum[]> {
  const term = q.trim().replace(/[%_\\]/g, "");
  const pattern = `%${term}%`;
  const text = term
    ? sql`and (
        c.title ilike ${pattern}
        or exists (
          select 1 from collection_songs match
          join songs matched on matched.id = match.song_id
          where match.collection_id = c.id
            and matched.status = 'published'
            and (matched.title ilike ${pattern} or coalesce(matched.style, '') ilike ${pattern})
        )
      )`
    : sql``;
  const rows = await queryRows<AlbumRow>(
    db,
    sql`select c.slug, c.title, c.cover_key
      from collections c
      where c.slug <> ${SINGLES_COLLECTION_SLUG}
        and exists (
          select 1 from collection_songs cs
          join songs s on s.id = cs.song_id
          where cs.collection_id = c.id and s.status = 'published'
        )
        ${text}
      order by c.title`,
  );
  return rows.filter((row) => isAlbumCollection(row.slug)).map(toAlbum);
}

/** Albums this song belongs to, so the track page can link back. The audio file is not copied. */
export async function albumsForSongDb(db: Db, songId: string): Promise<PublicAlbum[]> {
  if (!SONG_ID.test(songId)) return [];
  const rows = await queryRows<AlbumRow>(
    db,
    sql`select c.slug, c.title, c.cover_key
      from collections c
      join collection_songs member on member.collection_id = c.id
      where member.song_id = ${songId}
        and c.slug <> ${SINGLES_COLLECTION_SLUG}
      order by c.title`,
  );
  return rows.map(toAlbum);
}

export async function albumsForSong(songId: string): Promise<PublicAlbum[]> {
  const db = getDb();
  if (!db) return [];
  return albumsForSongDb(db, songId);
}

export type SitemapCollection = { slug: string; updatedAt: Date };

export async function listSitemapCollections(): Promise<SitemapCollection[]> {
  const db = getDb();
  if (!db) return [{ slug: SAMPLE_COLLECTION_SLUG, updatedAt: new Date() }];
  return db
    .select({ slug: collections.slug, updatedAt: collections.updatedAt })
    .from(collections)
    .where(
      sql`exists (select 1 from collection_songs cs join songs s on s.id = cs.song_id where cs.collection_id = ${sql.raw('"collections"."id"')} and s.status = 'published')`,
    );
}

// ---------------------------------------------------------------- admin

export type AdminCollectionRow = {
  id: string;
  slug: string;
  title: string;
  songCount: number;
  publishedCount: number;
};

export async function listAdminCollections(db: Db): Promise<AdminCollectionRow[]> {
  const outerId = sql.raw('"collections"."id"');
  return db
    .select({
      id: collections.id,
      slug: collections.slug,
      title: collections.title,
      songCount: sql<number>`(select count(*)::int from collection_songs cs where cs.collection_id = ${outerId})`,
      publishedCount: sql<number>`(select count(*)::int from collection_songs cs join songs s on s.id = cs.song_id where cs.collection_id = ${outerId} and s.status = 'published')`,
    })
    .from(collections)
    .orderBy(asc(collections.title));
}

export type AdminCollectionSong = {
  id: string;
  catalogueId: string;
  title: string;
  status: "draft" | "scheduled" | "published";
  hasCover: boolean;
};

export type AdminCollection = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverSongId: string | null;
  songs: AdminCollectionSong[];
};

/** The collection with its songs in order, in every status, for the editor. */
export async function getAdminCollection(db: Db, id: string): Promise<AdminCollection | null> {
  const [row] = await db.select().from(collections).where(eq(collections.id, id)).limit(1);
  if (!row) return null;
  const list = await db
    .select({
      id: songs.id,
      catalogueId: songs.catalogueId,
      title: songs.title,
      status: songs.status,
      coverKey: songs.coverKey,
    })
    .from(collectionSongs)
    .innerJoin(songs, eq(songs.id, collectionSongs.songId))
    .where(eq(collectionSongs.collectionId, row.id))
    .orderBy(asc(collectionSongs.position), asc(songs.title));
  const coverSong = row.coverKey && COVER_KEY.test(row.coverKey) ? list.find((s) => s.coverKey === row.coverKey) : undefined;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    coverSongId: coverSong?.id ?? null,
    songs: list.map((song) => ({
      id: song.id,
      catalogueId: song.catalogueId,
      title: song.title,
      status: song.status,
      hasCover: Boolean(song.coverKey),
    })),
  };
}

async function uniqueCollectionSlug(db: Db, base: string, ignoreId?: string): Promise<string> {
  const root = base || "collection";
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
    const [existing] = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, candidate)).limit(1);
    if (!existing || existing.id === ignoreId) return candidate;
  }
  return `${root}-${Date.now()}`;
}

export async function createCollection(db: Db, actor: Actor, input: CollectionCreateInput) {
  const slug = await uniqueCollectionSlug(db, slugify(input.title));
  const [created] = await db
    .insert(collections)
    .values({ title: input.title, slug, description: input.description ?? null })
    .returning();
  if (!created) throw new Error("Collection insert failed");
  await writeAudit(db, actor, "collection.create", created.id, { title: created.title });
  return created;
}

/**
 * Saves the title, description, song order and cover in one step. Song ids are checked against the
 * songs table; the cover is always taken from a song in the list, never from a path in the request.
 */
export async function updateCollection(db: Db, actor: Actor, id: string, input: CollectionUpdateInput) {
  const [current] = await db.select().from(collections).where(eq(collections.id, id)).limit(1);
  if (!current) throw new Error("Collection not found");

  const unique = [...new Set(input.songIds)];
  const known =
    unique.length > 0
      ? await db.select({ id: songs.id, coverKey: songs.coverKey }).from(songs).where(inArray(songs.id, unique))
      : [];
  const knownIds = new Set(known.map((song) => song.id));
  if (unique.some((songId) => !knownIds.has(songId))) throw new Error("Unknown song in the list");

  let coverKey: string | null = null;
  if (input.coverSongId) {
    if (!unique.includes(input.coverSongId)) throw new Error("The cover song must be in the collection");
    coverKey = known.find((song) => song.id === input.coverSongId)?.coverKey ?? null;
  }

  await db.transaction(async (tx) => {
    await tx
      .update(collections)
      .set({ title: input.title, description: input.description ?? null, coverKey })
      .where(eq(collections.id, id));
    await tx.delete(collectionSongs).where(eq(collectionSongs.collectionId, id));
    if (unique.length > 0) {
      await tx
        .insert(collectionSongs)
        .values(unique.map((songId, index) => ({ collectionId: id, songId, position: index + 1 })));
    }
  });
  await writeAudit(db, actor, "collection.update", id, { title: input.title, songs: unique.length });
  return { id, slug: current.slug };
}

export async function deleteCollection(db: Db, actor: Actor, id: string): Promise<string | null> {
  const [row] = await db.delete(collections).where(eq(collections.id, id)).returning({ slug: collections.slug });
  if (row) await writeAudit(db, actor, "collection.delete", id, { slug: row.slug });
  return row?.slug ?? null;
}
