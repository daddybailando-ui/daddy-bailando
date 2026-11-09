import { sql, type SQL } from "drizzle-orm";
import { songs } from "@/lib/db/schema";

/** Songs that are not on an album live in this collection (decision 65). It is not shown as an album. */
export const SINGLES_COLLECTION_SLUG = "singles";

/** Every other collection is an album. The singles collection is the browse list, not an album. */
export function isAlbumCollection(slug: string): boolean {
  return slug !== SINGLES_COLLECTION_SLUG;
}

/**
 * A song may appear in the singles lists when it is not only an album track.
 * A recording that is both a single and an album track stays one row and appears once, as the single.
 */
export function singlesCatalogueCondition(): SQL {
  const songId = sql`${songs.id}`;
  return sql`not (
    exists (
      select 1 from collection_songs album_track
      join collections album on album.id = album_track.collection_id
      where album_track.song_id = ${songId}
        and album.slug <> ${SINGLES_COLLECTION_SLUG}
    )
    and not exists (
      select 1 from collection_songs single_track
      join collections single_collection on single_collection.id = single_track.collection_id
      where single_track.song_id = ${songId}
        and single_collection.slug = ${SINGLES_COLLECTION_SLUG}
    )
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
