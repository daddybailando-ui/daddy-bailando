"use client";

import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/Cover";
import { Highlight } from "@/components/ui/Highlight";
import { Link } from "@/i18n/navigation";
import { formatDuration } from "@/lib/money";
import type { SongSearchState } from "./useSongSearch";

/** The answer to a search: top songs, a message when there are none, and a link to all results. */
export function SearchResults({ state, onNavigate }: { state: SongSearchState; onNavigate?: () => void }) {
  const t = useTranslations();
  const { current, loading, trimmed } = state;
  const allHref = `/songs?q=${encodeURIComponent(trimmed)}`;

  return (
    <div aria-live="polite" aria-busy={loading}>
      {loading ? <p className="py-3 text-soft">{t("common.loading")}</p> : null}
      {current?.failed ? <p className="py-3 text-error">{t("library.searchFailed")}</p> : null}
      {current && !current.failed && current.songs.length === 0 && current.albums.length === 0 ? (
        <p className="py-3 text-soft">{t("library.searchEmpty")}</p>
      ) : null}
      {current && current.albums.length > 0 ? (
        <div className="mb-3">
          <h2 className="px-2 pb-1 font-heading text-sm font-semibold text-soft">{t("library.albumsTitle")}</h2>
          <ul className="flex flex-col">
            {current.albums.map((album) => (
              <li key={album.slug}>
                <Link
                  href={`/collections/${album.slug}`}
                  onClick={onNavigate}
                  className="flex min-h-14 items-center gap-3 rounded-input p-2 transition-colors duration-150 hover:bg-raised active:bg-line"
                >
                  <span className="size-12 shrink-0 overflow-hidden rounded-input">
                    <Cover coverKey={album.coverKey} title={album.title} sizes="48px" className="rounded-input" />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-heading font-semibold">
                    <Highlight text={album.title} query={trimmed} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {current && current.songs.length > 0 ? (
        <>
          {current.albums.length > 0 ? (
            <h2 className="px-2 pb-1 font-heading text-sm font-semibold text-soft">{t("library.singlesLabel")}</h2>
          ) : null}
          <ul className="flex flex-col">
            {current.songs.map((song) => (
              <li key={song.id}>
                <Link
                  href={`/songs/${song.slug}`}
                  onClick={onNavigate}
                  className="flex min-h-14 items-center gap-3 rounded-input p-2 transition-colors duration-150 hover:bg-raised active:bg-line"
                >
                  <span className="size-12 shrink-0 overflow-hidden rounded-input">
                    <Cover coverKey={song.coverKey} title={song.title} sizes="48px" className="rounded-input" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-heading font-semibold">
                      <Highlight text={song.title} query={trimmed} />
                    </span>
                    <span className="type-small block truncate text-soft">
                      {song.style} · {formatDuration(song.lengthSeconds)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={allHref}
            onClick={onNavigate}
            className="mt-2 flex min-h-12 items-center rounded-input px-2 font-medium text-accent-hover underline-offset-4 hover:underline"
          >
            {t("library.seeAll", { count: current.total })}
          </Link>
        </>
      ) : current && current.albums.length > 0 ? (
        <Link
          href={allHref}
          onClick={onNavigate}
          className="mt-2 flex min-h-12 items-center rounded-input px-2 font-medium text-accent-hover underline-offset-4 hover:underline"
        >
          {t("library.seeAll", { count: current.albums.length })}
        </Link>
      ) : null}
    </div>
  );
}
