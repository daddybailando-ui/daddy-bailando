"use client";

import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/Cover";
import { PlayButton } from "@/components/ui/Song";
import { playerActions } from "@/lib/player/store";
import type { SongSummary } from "@/lib/types";
import { usePlayer } from "@/components/player/usePlayer";

/** Large real cover with a play button on top (FR-SONG-02). */
export function CoverPlay({ song }: { song: SongSummary }) {
  const t = useTranslations("songs");
  const player = usePlayer();
  const active = player.queue[player.index]?.id === song.id;
  const playing = active && player.playing;

  return (
    <div className="relative rounded-card shadow-[0_0_64px_var(--glow)]">
      <Cover coverKey={song.coverKey} title={song.title} priority sizes="(min-width: 1024px) 480px, 92vw" />
      {song.upcoming ? null : (
        <div className="absolute bottom-4 right-4">
          <PlayButton
            className="disc-glow"
            active={active}
            playing={playing}
            loading={active && player.loading}
            label={`${playing ? t("pause") : t("play")}: ${song.title}`}
            hint={playing ? t("pause") : t("play")}
            onClick={() => playerActions.playSong(song, undefined, "song")}
            size="lg"
          />
        </div>
      )}
    </div>
  );
}
