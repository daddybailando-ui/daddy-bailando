"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { usePlayer, usePlayerPosition } from "@/components/player/usePlayer";
import { Waveform } from "@/components/player/Waveform";
import { Button } from "@/components/ui/Button";
import { PlayButton } from "@/components/ui/Song";
import { formatDuration } from "@/lib/money";
import { playerActions } from "@/lib/player/store";
import type { SongSummary } from "@/lib/types";

/**
 * Player block under the title (FR-SONG-04): waveform, current time and length, with a note saying
 * whether guests hear the preview or the whole song.
 */
export function SongPlayerBlock({
  song,
  fullPlay,
  previewSeconds,
}: {
  song: SongSummary;
  fullPlay: boolean;
  previewSeconds: number;
}) {
  const t = useTranslations("song");
  const songs = useTranslations("songs");
  const auth = useAuth();
  const player = usePlayer();
  const position = usePlayerPosition();

  const active = player.queue[player.index]?.id === song.id;
  const shown = active ? position : 0;
  const duration = active && player.duration > 0 ? player.duration : song.lengthSeconds;
  const mayHearFull = fullPlay || (auth.signedIn && auth.memberFullPlay);
  const preview = active && player.queue.length > 0 ? player.preview : !mayHearFull;
  // Only for signed-out visitors, and only when signing in would actually unlock the whole song.
  const holdsSignIn = preview && !auth.signedIn && auth.authEnabled && auth.memberFullPlay;
  const offerSignIn = holdsSignIn && auth.ready;
  const playing = active && player.playing;

  return (
    <section aria-label={t("playerLabel")} className="panel-glow flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-center gap-4">
        <PlayButton
          active={active}
          playing={playing}
          loading={active && player.loading}
          label={`${playing ? songs("pause") : songs("play")}: ${song.title}`}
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
      {holdsSignIn ? (
        // The space is kept while the session is being looked up, so the page does not jump.
        <div className="min-h-12">
          {offerSignIn ? (
            <Button
              variant="secondary"
              size="lg"
              data-testid="song-play-full"
              onClick={() => auth.requireAuth({ type: "play", song }, () => undefined)}
              className="w-full sm:w-auto"
            >
              <Lock className="size-4" strokeWidth={1.5} aria-hidden="true" />
              {t("playFull")}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="type-numbers text-sm text-soft" data-testid="song-time">
          {formatDuration(shown)} / {formatDuration(duration)}
        </p>
        <p className="type-small text-soft" data-testid="song-play-note">
          {preview ? t("previewNote", { seconds: previewSeconds }) : t("fullNote")}
        </p>
      </div>
    </section>
  );
}
