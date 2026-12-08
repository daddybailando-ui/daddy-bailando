"use client";

import { useTranslations } from "next-intl";
import { PreviewUpsell } from "@/components/player/PreviewUpsell";
import { usePlayer, usePlayerPosition } from "@/components/player/usePlayer";
import { Waveform } from "@/components/player/Waveform";
import { PlayButton } from "@/components/ui/Song";
import { formatDuration } from "@/lib/money";
import { playerActions } from "@/lib/player/store";
import type { QueuedSong } from "@/lib/types";

/**
 * Player block under the title (FR-SONG-04). The server decides preview or full; this block only shows that answer.
 */
export function SongPlayerBlock({ song, previewSeconds }: { song: QueuedSong; previewSeconds: number }) {
  const t = useTranslations("song");
  const songs = useTranslations("songs");
  const player = usePlayer();
  const position = usePlayerPosition();

  const active = player.queue[player.index]?.id === song.id;
  const shown = active ? position : 0;
  const duration = active && player.duration > 0 ? player.duration : song.lengthSeconds;
  const preview = active && player.preview;
  const playing = active && player.playing;

  return (
    <section aria-label={t("playerLabel")} className="panel-glow flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <PlayButton
          active={active}
          playing={playing}
          loading={active && player.loading}
          label={`${playing ? songs("pause") : songs("play")}: ${song.title}`}
          hint={playing ? songs("pause") : songs("play")}
          onClick={() => playerActions.playSong(song, undefined, "song")}
        />
        <div className="min-w-0 flex-1">
          <Waveform
            songId={song.id}
            duration={duration}
            position={shown}
            onSeek={(seconds) =>
              active ? playerActions.seek(seconds) : playerActions.playSong(song, undefined, "song", Math.max(seconds, 0.01))
            }
          />
        </div>
      </div>
      <PreviewUpsell song={song} visible={preview} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="type-numbers text-sm text-soft" data-testid="song-time">
          {formatDuration(shown)} / {formatDuration(duration)}
        </p>
        <p className="type-small text-soft" data-testid="song-play-note">
          {active && !player.loading ? (preview ? t("previewNote", { seconds: previewSeconds }) : t("fullNote")) : ""}
        </p>
      </div>
    </section>
  );
}
