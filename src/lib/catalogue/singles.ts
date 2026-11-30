import { eq, sql, type SQL } from "drizzle-orm";
import { songs } from "@/lib/db/schema";

/** Songs that are not on an album live in this collection (decision 65). It is not shown as an album. */
export const SINGLES_COLLECTION_SLUG = "singles";

/** Every other collection is an album. The singles collection is the browse list, not an album. */
export function isAlbumCollection(slug: string): boolean {
  return slug !== SINGLES_COLLECTION_SLUG;
}

/**
 * Public lists (the song grid, home lists and search) show a row only when it is stored as a single.
 * A recording that is also on an album stays one row and appears once, as the single, with its own cover.
 * An album track stays off those lists even when "all versions" is on. Album pages read the collection, not this flag.
 */
export function singlesCatalogueCondition(): SQL {
  return sql`${eq(songs.catalogueRole, "single")} and not exists (
    select 1
    from collection_songs album_member
    join collections album on album.id = album_member.collection_id
    where album_member.song_id = "songs"."id" and album.slug <> ${SINGLES_COLLECTION_SLUG}
  )`;
}

/** Album pages show the album cover on every track. The stored cover and the audio file are unchanged. */
export function withAlbumCover<T extends { coverKey: string | null }>(
  albumCover: string | null,
  tracks: readonly T[],
): T[] {
  if (!albumCover) return [...tracks];
  return tracks.map((track) => ({ ...track, coverKey: albumCover }));
}
