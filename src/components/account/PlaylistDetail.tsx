"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { PlayableSongRow } from "@/components/player/PlayableSong";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { useToast } from "@/components/ui/Toast";
import { playerActions } from "@/lib/player/store";
import type { SongSummary } from "@/lib/types";

const iconButton =
  "flex size-12 items-center justify-center rounded-pill text-soft transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-surface disabled:cursor-not-allowed disabled:opacity-45";

/** One playlist: play all, reorder and remove songs (FR-ACC-03). Changes are saved on the server at once (FR-ACC-10). */
export function PlaylistDetail({
  playlistId,
  initialSongs,
  locale,
}: {
  playlistId: string;
  initialSongs: SongSummary[];
  locale: string;
}) {
  const t = useTranslations("accountPlaylists");
  const toast = useToast();
  const [songs, setSongs] = useState(initialSongs);
  const [busy, setBusy] = useState(false);

  const playable = songs.filter((song) => !song.upcoming);

  async function save(next: SongSummary[], previous: SongSummary[], request: () => Promise<Response>) {
    setSongs(next);
    setBusy(true);
    try {
      const response = await request();
      if (!response.ok) {
        setSongs(previous);
        toast.show(t("failed"), "error");
      }
    } catch {
      setSongs(previous);
      toast.show(t("failed"), "error");
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, by: -1 | 1) {
    const target = index + by;
    if (busy || target < 0 || target >= songs.length) return;
    const next = [...songs];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    void save(next, songs, () =>
      fetch(`/api/playlists/${playlistId}/songs`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songIds: next.map((song) => song.id) }),
      }),
    );
  }

  function remove(songId: string) {
    if (busy) return;
    void save(
      songs.filter((song) => song.id !== songId),
      songs,
      () =>
        fetch(`/api/playlists/${playlistId}/songs`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ songId }),
        }),
    );
  }

  if (songs.length === 0) {
    return (
      <div className="card-surface flex flex-col items-start gap-4 p-6" data-testid="playlist-empty">
        <p className="text-soft">{t("emptyPlaylist")}</p>
        <Button href="/songs">{t("browse")}</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button
          size="lg"
          disabled={playable.length === 0}
          onClick={() => {
            const first = playable[0];
            if (first) playerActions.playSong(first, playable, "other");
          }}
        >
          {t("playAll")}
        </Button>
      </div>
      <ol className="flex flex-col gap-2" data-testid="playlist-songs">
        {songs.map((song, index) => (
          <li key={song.id} className="flex flex-wrap items-center gap-1 sm:flex-nowrap">
            <div className="min-w-0 flex-1">
              <PlayableSongRow song={song} songs={playable} locale={locale} source="other" />
            </div>
            <div className="flex shrink-0 items-center">
              <Tooltip label={t("moveUp")}>
              <button
                type="button"
                className={iconButton}
                aria-label={`${t("moveUp")}: ${song.title}`}
                disabled={index === 0 || busy}
                onClick={() => move(index, -1)}
              >
                <ArrowUp className="size-5" strokeWidth={1.5} aria-hidden="true" />
              </button>
              </Tooltip>
              <Tooltip label={t("moveDown")}>
              <button
                type="button"
                className={iconButton}
                aria-label={`${t("moveDown")}: ${song.title}`}
                disabled={index === songs.length - 1 || busy}
                onClick={() => move(index, 1)}
              >
                <ArrowDown className="size-5" strokeWidth={1.5} aria-hidden="true" />
              </button>
              </Tooltip>
              <Tooltip label={t("removeSong")}>
              <button
                type="button"
                className={iconButton}
                aria-label={`${t("removeSong")}: ${song.title}`}
                disabled={busy}
                onClick={() => remove(song.id)}
              >
                <X className="size-5" strokeWidth={1.5} aria-hidden="true" />
              </button>
              </Tooltip>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
