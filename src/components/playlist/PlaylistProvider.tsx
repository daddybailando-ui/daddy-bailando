"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useRequireAuth } from "@/components/auth/AuthProvider";
import type { SongSummary } from "@/lib/types";

// The picker loads the first time someone chooses "Add to playlist" (NFR-03).
const PlaylistPicker = dynamic(() => import("./PlaylistPicker").then((module) => module.PlaylistPicker));

type PlaylistContextValue = {
  /** Opens the add-to-playlist sheet for a song, from a card, row, song page or the player (FR-ACC-04). */
  openPlaylistPicker: (song: SongSummary) => void;
};

const PlaylistContext = createContext<PlaylistContextValue | null>(null);

export function PlaylistProvider({ children }: { children: ReactNode }) {
  const [song, setSong] = useState<SongSummary | null>(null);
  const requireAuth = useRequireAuth();
  // Playlists belong to an account (FR-ACC-04): a signed-out visitor gets the sign-in dialog first.
  const openPlaylistPicker = useCallback(
    (next: SongSummary) => requireAuth({ type: "playlist", song: next }, () => setSong(next)),
    [requireAuth],
  );
  const value = useMemo(() => ({ openPlaylistPicker }), [openPlaylistPicker]);

  return (
    <PlaylistContext.Provider value={value}>
      {children}
      {song ? <PlaylistPicker key={song.id} song={song} onClose={() => setSong(null)} /> : null}
    </PlaylistContext.Provider>
  );
}

export function usePlaylistPicker(): PlaylistContextValue {
  const context = useContext(PlaylistContext);
  // Outside the provider (the component gallery) the buttons simply do nothing.
  return context ?? { openPlaylistPicker: () => undefined };
}
