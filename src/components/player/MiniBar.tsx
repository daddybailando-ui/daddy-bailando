"use client";

import {
  ChevronsUp,
  ListMusic,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useTranslations } from "next-intl";
import { Spinner } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { iconSwapVariants, playerBarVariants } from "@/lib/motion";
import { Cover } from "@/components/ui/Cover";
import { formatDuration } from "@/lib/money";
import { nextIndex } from "@/lib/player/queue";
import { playerActions, type PlayerSnapshot } from "@/lib/player/store";
import type { SongSummary } from "@/lib/types";
import { PreviewUpsell } from "./PreviewUpsell";
import { usePlayer, usePlayerPosition } from "./usePlayer";

const iconClass =
  "flex size-10 shrink-0 items-center justify-center rounded-pill text-ink transition-colors duration-150 hover:bg-raised active:bg-surface disabled:cursor-not-allowed disabled:opacity-45";

function songOf(player: PlayerSnapshot): SongSummary | null {
  return player.queue[player.index] ?? null;
}

export function MiniBar({ onOpen }: { onOpen: (opener: HTMLElement) => void }) {
  const t = useTranslations("player");
  const player = usePlayer();
  const position = usePlayerPosition();
  const song = songOf(player);
  if (!song) return null;

  const duration = player.duration > 0 ? player.duration : song.lengthSeconds;
  const ratio = duration > 0 ? Math.min(1, position / duration) : 0;
  const canNext =
    nextIndex(
      { items: player.queue, index: player.index },
      { repeat: player.repeat === "one" ? "off" : player.repeat, shuffle: player.shuffle },
    ) !== null;
  const playLabel = `${player.playing ? t("pause") : t("play")}: ${song.title}`;

  return (
    <m.section
      aria-label={t("region")}
      className="glass fixed inset-x-0 bottom-0 z-[75] border-t border-line shadow-[0_-8px_32px_var(--glow)]"
      style={{ height: "calc(var(--player-h) + var(--safe-bottom))", paddingBottom: "var(--safe-bottom)" }}
      variants={playerBarVariants}
      initial="hidden"
      animate="visible"
    >
      <div
        aria-hidden="true"
        className="logo-gradient absolute inset-x-0 top-0 h-0.5 origin-left transition-transform duration-[250ms] ease-linear"
        style={{ transform: `scaleX(${ratio})` }}
      />
      <div className="mx-auto flex h-[var(--player-h)] max-w-[1280px] items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <button
          type="button"
          onClick={(event) => onOpen(event.currentTarget)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-input py-1 text-left lg:hidden"
          aria-label={`${t("nowPlaying")}: ${song.title}`}
        >
          <CoverThumb song={song} />
          <Title song={song} preview={player.preview} />
        </button>
        <button
          type="button"
          onClick={(event) => onOpen(event.currentTarget)}
          className="hidden min-w-0 flex-1 items-center gap-3 rounded-input py-1 text-left lg:flex"
          aria-label={`${t("nowPlaying")}: ${song.title}`}
        >
          <CoverThumb song={song} />
          <span className="min-w-0">
            <span className="block truncate font-heading font-semibold">{song.title}</span>
            <TitleMeta song={song} preview={player.preview} />
          </span>
        </button>

        <PreviewUpsell song={song} visible={player.preview} />

        <div className="flex items-center gap-1">
          <span className="hidden lg:contents">
            <Tooltip label={t("previous")}>
              <button
                type="button"
                className={iconClass}
                aria-label={t("previous")}
                onClick={() => playerActions.previous()}
              >
                <SkipBack className="size-5 fill-current" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </Tooltip>
          </span>
          <Tooltip label={player.playing ? t("pause") : t("play")}>
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-pill bg-accent text-on-accent transition-colors duration-150 hover:bg-accent-hover active:bg-accent-press disabled:opacity-45"
            aria-label={playLabel}
            aria-pressed={player.playing}
            aria-busy={player.loading || undefined}
            onClick={() => playerActions.toggle()}
          >
            {player.loading ? (
              <Spinner />
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <m.span
                  key={player.playing ? "pause" : "play"}
                  variants={iconSwapVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="flex"
                >
                  {player.playing ? (
                    <Pause className="size-5 fill-current" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Play className="size-5 fill-current" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </m.span>
              </AnimatePresence>
            )}
          </button>
          </Tooltip>
          <Tooltip label={t("next")}>
          <button
            type="button"
            className={iconClass}
            aria-label={t("next")}
            disabled={!canNext}
            onClick={() => playerActions.next()}
          >
            <SkipForward className="size-5 fill-current" strokeWidth={1.5} aria-hidden="true" />
          </button>
          </Tooltip>
        </div>

        <label className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
          <span className="sr-only">{t("seek")}</span>
          <input
            type="range"
            className="player-range w-full"
            min={0}
            max={duration}
            step={0.1}
            value={Math.min(position, duration)}
            aria-valuetext={`${formatDuration(position)} / ${formatDuration(duration)}`}
            onChange={(event) => playerActions.seek(Number(event.target.value))}
          />
        </label>
        <p className="type-numbers hidden w-24 shrink-0 text-right text-sm text-soft lg:block">
          {formatDuration(position)} / {formatDuration(duration)}
        </p>

        <div className="hidden items-center gap-1 lg:flex">
          <Tooltip label={player.muted ? t("unmute") : t("mute")}>
          <button
            type="button"
            className={iconClass}
            aria-label={player.muted ? t("unmute") : t("mute")}
            aria-pressed={player.muted}
            onClick={() => playerActions.toggleMute()}
          >
            {player.muted || player.volume === 0 ? (
              <VolumeX className="size-5" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Volume2 className="size-5" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
          </Tooltip>
          <label>
            <span className="sr-only">{t("volume")}</span>
            <input
              type="range"
              className="player-range w-24"
              min={0}
              max={1}
              step={0.01}
              value={player.muted ? 0 : player.volume}
              onChange={(event) => playerActions.setVolume(Number(event.target.value))}
            />
          </label>
        </div>

        <Tooltip label={t("nowPlaying")}>
        <button
          type="button"
          className={iconClass}
          aria-label={t("nowPlaying")}
          onClick={(event) => onOpen(event.currentTarget)}
        >
          <ChevronsUp className="size-5" strokeWidth={1.5} aria-hidden="true" />
        </button>
        </Tooltip>
        <span className="hidden lg:contents">
          <Tooltip label={t("queue")}>
            <button
              type="button"
              className={iconClass}
              aria-label={t("queue")}
              onClick={(event) => onOpen(event.currentTarget)}
            >
              <ListMusic className="size-5" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </Tooltip>
        </span>
      </div>
      <p className="sr-only" aria-live="polite">
        {player.error ? t("error") : player.loading ? t("buffering") : ""}
      </p>
      {player.error ? (
        <p className="absolute inset-x-0 top-1 text-center text-sm text-error" role="status">
          {t("error")}
        </p>
      ) : null}
    </m.section>
  );
}

function CoverThumb({ song }: { song: SongSummary }) {
  return (
    <span className="size-12 shrink-0 overflow-hidden rounded-input lg:size-14">
      <Cover coverKey={song.coverKey} title={song.title} sizes="48px" className="rounded-input" />
    </span>
  );
}

function Title({ song, preview }: { song: SongSummary; preview: boolean }) {
  return (
    <span className="min-w-0">
      <span className="block truncate font-heading font-semibold">{song.title}</span>
      <TitleMeta song={song} preview={preview} />
    </span>
  );
}

function TitleMeta({ song, preview }: { song: SongSummary; preview: boolean }) {
  const t = useTranslations("player");
  return (
    <span className="type-small block truncate text-soft">
      {preview ? `${t("preview")} · ` : ""}
      {song.style}
    </span>
  );
}
