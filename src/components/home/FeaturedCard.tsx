"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePlayer } from "@/components/player/usePlayer";
import { useBuy } from "@/components/song/useBuy";
import { Button } from "@/components/ui/Button";
import { Cover } from "@/components/ui/Cover";
import { PlayButton } from "@/components/ui/Song";
import { PriceTag } from "@/components/ui/Misc";
import { Link } from "@/i18n/navigation";
import { formatDuration } from "@/lib/money";
import { playerActions } from "@/lib/player/store";
import type { SongSummary } from "@/lib/types";

/**
 * Featured release (FR-HOME-05): real cover, label, title, style, year, length, a large orange play
 * button, and the price with a Buy button. A song with no cover shows the generated cover (FR-HOME-14).
 */
export function FeaturedCard({ song }: { song: SongSummary }) {
  const t = useTranslations("home");
  const songs = useTranslations("songs");
  const locale = useLocale();
  const player = usePlayer();
  const { buy } = useBuy(song);
  const active = player.queue[player.index]?.id === song.id;
  const playing = active && player.playing;
  const format = song.formats[0];

  return (
    <article aria-labelledby="featured-title" className="panel-glow flex flex-col gap-4 p-5 sm:flex-row sm:items-center lg:flex-col lg:items-stretch lg:p-6">
      <div className="relative w-full max-w-[220px] shrink-0 self-center sm:self-auto lg:max-w-[240px] lg:self-center">
        <Link href={`/songs/${song.slug}`} tabIndex={-1} aria-hidden="true" className="block">
          <Cover coverKey={song.coverKey} title={song.title} priority sizes="(min-width: 1024px) 240px, 180px" />
        </Link>
        <div className="absolute bottom-2 right-2">
          <PlayButton
            className="disc-glow"
            active={active}
            playing={playing}
            loading={active && player.loading}
            label={`${playing ? songs("pause") : songs("play")}: ${song.title}`}
            hint={playing ? songs("pause") : songs("play")}
            onClick={() => playerActions.playSong(song, undefined, "home")}
            size="lg"
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <p className="eyebrow mb-1">{t("featuredLabel")}</p>
          <h2 id="featured-title" className="type-h2">
            <Link href={`/songs/${song.slug}`} className="hover:underline">
              {song.title}
            </Link>
          </h2>
          <p className="text-soft">
            {song.style} · {song.year} · {formatDuration(song.lengthSeconds)}
          </p>
        </div>
        {format ? (
          <div className="flex items-center gap-4">
            <PriceTag cents={song.priceCents} locale={locale} className="text-lg" />
            <Button size="lg" onClick={() => buy(format)}>
              {songs("buy")}
            </Button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
