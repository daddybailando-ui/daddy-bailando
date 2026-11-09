"use client";

import { useEffect, useState } from "react";
import type { SongSummary } from "@/lib/types";

export const SEARCH_MIN_CHARS = 2;
const DELAY_MS = 200;

export type AlbumHit = { slug: string; title: string; coverKey: string | null };

type Found = { query: string; songs: SongSummary[]; albums: AlbumHit[]; total: number; failed: boolean };

export type SongSearchState = {
  /** The query with spaces tidied. */
  trimmed: string;
  /** Long enough to search (two characters, FR-HOME-04). */
  ready: boolean;
  loading: boolean;
  /** The answer for the current query; null while it is loading or before the query is long enough. */
  current: Found | null;
};

/** Debounced search against `/api/search` for the search overlay and the home search (FR-LIB-13, FR-HOME-04). */
export function useSongSearch(query: string): SongSearchState {
  const [found, setFound] = useState<Found | null>(null);
  const trimmed = query.replace(/\s+/g, " ").trim();
  const ready = trimmed.length >= SEARCH_MIN_CHARS;

  useEffect(() => {
    if (trimmed.length < SEARCH_MIN_CHARS) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("search failed");
        const body = (await response.json()) as { songs: SongSummary[]; albums?: PublicAlbum[]; total: number };
        setFound({ query: trimmed, songs: body.songs, albums: body.albums ?? [], total: body.total, failed: false });
      } catch (error) {
        if ((error as { name?: string }).name === "AbortError") return;
        setFound({ query: trimmed, songs: [], albums: [], total: 0, failed: true });
      }
    }, DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const current = ready && found?.query === trimmed ? found : null;
  return { trimmed, ready, loading: ready && !current, current };
}
