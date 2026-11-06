/**
 * Playlist types and pure helpers. Safe to import from client components: no database code here
 * (the database lives in `lib/data/playlists.ts`, which is server only).
 */

export const PLAYLIST_TITLE_MAX = 80;

/** Limits come from the plans table (FR-ACC-05). Null means unlimited. */
export type PlaylistLimits = {
  playlistLimit: number | null;
  songLimit: number | null;
};

export type PlaylistSummary = {
  id: string;
  title: string;
  songCount: number;
  /** Set when the list was asked about one song: is it already in this playlist? */
  hasSong?: boolean;
};

export type PlaylistError = "playlist_limit" | "song_limit" | "not_found" | "invalid";

export type PlaylistResult<T> = { ok: true; value: T } | { ok: false; error: PlaylistError };

export function cleanPlaylistTitle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const title = value.replace(/\s+/g, " ").trim();
  if (title.length === 0 || title.length > PLAYLIST_TITLE_MAX) return null;
  return title;
}

export function atLimit(count: number, limit: number | null): boolean {
  return limit !== null && count >= limit;
}
