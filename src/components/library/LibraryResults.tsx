"use client";

import { useRef, useState, type ReactNode } from "react";
import { Play, Shuffle } from "lucide-react";
import { useTranslations } from "next-intl";
import { PlayableSongCard, PlayableSongRow } from "@/components/player/PlayableSong";
import { Button } from "@/components/ui/Button";
import { SongCardSkeleton } from "@/components/ui/Skeleton";
import { activeFilterCount, EMPTY_QUERY, toQueryString, type LibraryPage, type LibraryQuery } from "@/lib/library/params";
import { playerActions, playerStore } from "@/lib/player/store";
import { cn } from "@/lib/cn";
import type { SongSummary } from "@/lib/types";
import { useLibraryView } from "./LibraryControls";
import { useLibrary } from "./LibraryProvider";

const MAX_QUEUE = 500;

async function fetchPage(queryString: string, cursor: number, limit: number): Promise<LibraryPage> {
  const params = new URLSearchParams(queryString);
  params.set("cursor", String(cursor));
  params.set("limit", String(limit));
  const response = await fetch(`/api/songs?${params.toString()}`, { cache: "no-store" });
  if (!response.ok) throw new Error("page failed");
  return (await response.json()) as LibraryPage;
}

function shuffled<T>(items: ReadonlyArray<T>): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

/** The result list with Play all, Shuffle and Load more (FR-LIB-09, FR-LIB-10, FR-LIB-11, FR-LIB-12). */
export function LibraryResults({
  initial,
  locale,
  query,
}: {
  initial: LibraryPage;
  locale: string;
  query: LibraryQuery;
}) {
  const t = useTranslations("library");
  const { pending, apply } = useLibrary();
  const [view] = useLibraryView();
  const [songs, setSongs] = useState<SongSummary[]>(initial.songs);
  const [cursor, setCursor] = useState<number | null>(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const run = useRef(0);
  const queryString = toQueryString(query);

  async function loadMore() {
    if (cursor === null || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const page = await fetchPage(queryString, cursor, 24);
      setSongs((current) => {
        const known = new Set(current.map((song) => song.id));
        return [...current, ...page.songs.filter((song) => !known.has(song.id))];
      });
      setCursor(page.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  /** Fetches the rest of the result so a queue holds the whole result, not only the loaded part. */
  async function restOfResult(): Promise<SongSummary[]> {
    const rest: SongSummary[] = [];
    let next = cursor;
    while (next !== null && songs.length + rest.length < MAX_QUEUE) {
      const page = await fetchPage(queryString, next, 48);
      rest.push(...page.songs);
      next = page.nextCursor;
    }
    return rest;
  }

  async function playAll() {
    const first = songs.find((song) => !song.upcoming);
    if (!first) return;
    const mine = ++run.current;
    playerActions.playSong(first, songs, "library");
    if (cursor === null) return;
    try {
      const rest = await restOfResult();
      // Only extend the queue if the visitor has not started something else meanwhile.
      if (mine === run.current && playerStore.getSnapshot().queue[0]?.id === first.id) {
        playerActions.appendSongs(rest);
      }
    } catch {
      // The loaded songs keep playing.
    }
  }

  async function playShuffled() {
    setQueueing(true);
    const mine = ++run.current;
    try {
      const rest = cursor === null ? [] : await restOfResult();
      const all = shuffled([...songs, ...rest].filter((song) => !song.upcoming));
      const first = all[0];
      if (first && mine === run.current) playerActions.playSong(first, all, "library");
    } catch {
      const all = shuffled(songs.filter((song) => !song.upcoming));
      const first = all[0];
      if (first) playerActions.playSong(first, all, "library");
    } finally {
      setQueueing(false);
    }
  }

  const filtered = activeFilterCount(query) > 0 || query.q !== "";

  let body: ReactNode;
  if (songs.length === 0) {
    body = (
      <div className="card-surface flex flex-col items-start gap-4 p-6 sm:p-8" data-testid="library-empty">
        <h2 className="type-h3">{t("emptyTitle")}</h2>
        <p className="measure text-soft">{t("emptyText")}</p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => apply({ ...EMPTY_QUERY })}>{t("clearFilters")}</Button>
          <Button href="/contact" variant="secondary">
            {t("contactLink")}
          </Button>
        </div>
      </div>
    );
  } else if (view === "list") {
    body = (
      <div className="flex flex-col gap-1">
        {songs.map((song) => (
          <PlayableSongRow key={song.id} song={song} songs={songs} locale={locale} source="library" highlight={query.q} />
        ))}
      </div>
    );
  } else {
    body = (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {songs.map((song, index) => (
          <PlayableSongCard
            key={song.id}
            song={song}
            songs={songs}
            locale={locale}
            source="library"
            motionIndex={index}
            priority={index < 4}
            highlight={query.q}
          />
        ))}
        {loading ? Array.from({ length: 4 }, (_, i) => <SongCardSkeleton key={`s${i}`} />) : null}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-6 transition-opacity duration-150", pending && "opacity-60")} aria-busy={pending}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="type-small text-soft" role="status" aria-live="polite">
          {filtered ? t("results", { count: initial.total }) : t("count", { count: initial.total })}
        </p>
        {songs.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => void playAll()}>
              <Play className="size-5 fill-current" strokeWidth={1.5} aria-hidden="true" />
              {t("playAll")}
            </Button>
            <Button variant="secondary" loading={queueing} onClick={() => void playShuffled()}>
              <Shuffle className="size-5" strokeWidth={1.5} aria-hidden="true" />
              {t("shuffle")}
            </Button>
          </div>
        ) : null}
      </div>

      {body}

      {cursor !== null ? (
        <div className="flex flex-col items-center gap-3">
          {failed ? (
            <p role="alert" className="text-error">
              {t("loadFailed")}
            </p>
          ) : null}
          <Button variant="secondary" size="lg" loading={loading} onClick={() => void loadMore()}>
            {t("loadMore")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
