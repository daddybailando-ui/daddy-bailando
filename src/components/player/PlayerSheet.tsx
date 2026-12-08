"use client";

import { useRef, type RefObject, type TouchEvent } from "react";
import {
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { Dialog as RadixDialog, VisuallyHidden } from "radix-ui";
import { useLocale, useTranslations } from "next-intl";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { usePlaylistPicker } from "@/components/playlist/PlaylistProvider";
import { Button, Spinner } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { EqIcon } from "@/components/ui/Misc";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/money";
import { backdropVariants, sheetVariants } from "@/lib/motion";
import { nextIndex } from "@/lib/player/queue";
import { playerActions } from "@/lib/player/store";
import { ARTIST_NAME } from "@/lib/seo";
import { songHref } from "./PlayableSong";
import { PreviewUpsell } from "./PreviewUpsell";
import { CoverGlow, SpinningDisc } from "./SpinningDisc";
import { usePlayer, usePlayerPosition } from "./usePlayer";

const SWIPE_DISTANCE = 72;

const iconClass =
  "flex size-12 shrink-0 items-center justify-center rounded-pill text-ink transition-colors duration-150 hover:bg-raised active:bg-surface disabled:cursor-not-allowed disabled:opacity-45";

function swipeIgnored(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("button, a, input, label, [role='slider']"));
}

/**
 * Full-screen Now Playing (FR-PLAY-03, decision 70). The same player keeps running; this view
 * only shows it. Radix traps focus, closes on Escape, and returns focus to the control that opened it.
 */
export function PlayerSheet({
  open,
  onOpenChange,
  returnFocusTo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations("player");
  const songs = useTranslations("songs");
  const locale = useLocale();
  const toast = useToast();
  const { openCheckout } = useCheckout();
  const { openPlaylistPicker } = usePlaylistPicker();
  const player = usePlayer();
  const position = usePlayerPosition();
  const song = player.queue[player.index] ?? null;
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!song && !open) return null;
  if (!song) return null;

  const duration = player.duration > 0 ? player.duration : song.lengthSeconds;
  const repeatLabel =
    player.repeat === "one" ? t("repeatOne") : player.repeat === "all" ? t("repeatAll") : t("repeatOff");
  const canNext =
    nextIndex(
      { items: player.queue, index: player.index },
      { repeat: player.repeat === "one" ? "off" : player.repeat, shuffle: player.shuffle },
    ) !== null;
  const playLabel = `${player.playing ? t("pause") : t("play")}: ${song.title}`;

  function onTouchStart(event: TouchEvent) {
    if (swipeIgnored(event.target)) {
      start.current = null;
      return;
    }
    const touch = event.touches[0];
    if (touch) start.current = { x: touch.clientX, y: touch.clientY };
  }
  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const touch = event.changedTouches[0];
    const origin = start.current;
    start.current = null;
    if (!touch || !origin) return;
    if (event.currentTarget.scrollTop > 0) return;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    if (dy > SWIPE_DISTANCE && Math.abs(dy) > Math.abs(dx) * 1.5) onOpenChange(false);
  }

  async function share() {
    const url = `${window.location.origin}${songHref(locale, song!.slug)}`;
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
    if (typeof nav.share === "function") {
      try {
        await nav.share({ title: song!.title, url });
        return;
      } catch {
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.show(t("linkCopied"), "success");
    } catch {
      toast.show(t("linkFailed"), "error");
    }
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <RadixDialog.Portal forceMount>
            <RadixDialog.Overlay asChild forceMount>
              <m.div
                variants={backdropVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="fixed inset-0 z-[85] bg-black/70"
              />
            </RadixDialog.Overlay>
            <RadixDialog.Content
              forceMount
              aria-modal="true"
              data-testid="now-playing"
              aria-describedby={undefined}
              className="fixed inset-0 z-[90] outline-none"
              onOpenAutoFocus={(event) => {
                const close = document.getElementById("now-playing-close");
                if (close) {
                  event.preventDefault();
                  close.focus();
                }
              }}
              onCloseAutoFocus={(event) => {
                const trigger = returnFocusTo.current;
                if (trigger?.isConnected) {
                  event.preventDefault();
                  trigger.focus();
                }
              }}
            >
              <m.div
                variants={sheetVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
                className="relative flex h-full flex-col overflow-y-auto bg-bg text-ink"
                style={{
                  paddingTop: "var(--safe-top)",
                  paddingBottom: "calc(24px + var(--safe-bottom))",
                }}
              >
                <CoverGlow coverKey={song.coverKey} />
                <VisuallyHidden.Root>
                  <RadixDialog.Title>{t("nowPlaying")}</RadixDialog.Title>
                  <RadixDialog.Description>{song.title}</RadixDialog.Description>
                </VisuallyHidden.Root>
                <div data-ad-slot="player" hidden />

                <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-5 pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)] lg:items-start lg:gap-12">
                  <div className="flex flex-col gap-6">
                    <div className="flex justify-end">
                      <Tooltip label={t("close")}>
                        <RadixDialog.Close id="now-playing-close" className={iconClass} aria-label={t("close")}>
                          <X className="size-6" strokeWidth={1.5} aria-hidden="true" />
                        </RadixDialog.Close>
                      </Tooltip>
                    </div>

                    <SpinningDisc coverKey={song.coverKey} title={song.title} playing={player.playing && !player.loading} />

                    <div className="text-center">
                      <h2 className="type-h2">{song.title}</h2>
                      <p className="mt-1 text-lg">{ARTIST_NAME}</p>
                      {song.albumTitle ? <p className="type-small mt-1 text-soft">{song.albumTitle}</p> : null}
                      {player.preview ? <p className="type-small mt-1 text-soft">{t("preview")}</p> : null}
                      {player.preview ? (
                        <div className="mt-3 flex justify-center">
                          <PreviewUpsell song={song} visible />
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="flex items-center gap-3">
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
                      <p className="type-numbers flex justify-between text-sm text-soft">
                        <span>{formatDuration(position)}</span>
                        <span>
                          {formatDuration(duration)}
                          {player.loading ? ` · ${t("buffering")}` : ""}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-3">
                      <Tooltip label={t("previous")}>
                        <button type="button" className={iconClass} aria-label={t("previous")} onClick={() => playerActions.previous()}>
                          <SkipBack className="size-7 fill-current" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </Tooltip>
                      <Tooltip label={player.playing ? t("pause") : t("play")}>
                      <button
                        type="button"
                        className="flex size-16 items-center justify-center rounded-pill bg-accent text-on-accent transition-colors duration-150 hover:bg-accent-hover active:bg-accent-press disabled:opacity-45"
                        aria-label={playLabel}
                        aria-pressed={player.playing}
                        aria-busy={player.loading || undefined}
                        onClick={() => playerActions.toggle()}
                      >
                        {player.loading ? (
                          <Spinner />
                        ) : player.playing ? (
                          <Pause className="size-8 fill-current" strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <Play className="size-8 fill-current" strokeWidth={1.5} aria-hidden="true" />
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
                        <SkipForward className="size-7 fill-current" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      </Tooltip>
                    </div>

                    <div className="flex items-center justify-center gap-3">
                      <Tooltip label={player.muted ? t("unmute") : t("mute")}>
                      <button
                        type="button"
                        className={iconClass}
                        aria-label={player.muted ? t("unmute") : t("mute")}
                        aria-pressed={player.muted}
                        onClick={() => playerActions.toggleMute()}
                      >
                        {player.muted || player.volume === 0 ? (
                          <VolumeX className="size-6" strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <Volume2 className="size-6" strokeWidth={1.5} aria-hidden="true" />
                        )}
                      </button>
                      </Tooltip>
                      <label className="w-full max-w-40">
                        <span className="sr-only">{t("volume")}</span>
                        <input
                          type="range"
                          className="player-range w-full"
                          min={0}
                          max={1}
                          step={0.01}
                          value={player.muted ? 0 : player.volume}
                          onChange={(event) => playerActions.setVolume(Number(event.target.value))}
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Tooltip label={repeatLabel}>
                      <button
                        type="button"
                        className={cn(iconClass, player.repeat !== "off" && "text-accent")}
                        aria-label={repeatLabel}
                        aria-pressed={player.repeat !== "off"}
                        onClick={() => playerActions.toggleRepeat()}
                      >
                        {player.repeat === "one" ? (
                          <Repeat1 className="size-6" strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <Repeat className="size-6" strokeWidth={1.5} aria-hidden="true" />
                        )}
                      </button>
                      </Tooltip>
                      <Tooltip label={player.shuffle ? t("shuffleOn") : t("shuffleOff")}>
                      <button
                        type="button"
                        className={cn(iconClass, player.shuffle && "text-accent")}
                        aria-label={player.shuffle ? t("shuffleOn") : t("shuffleOff")}
                        aria-pressed={player.shuffle}
                        onClick={() => playerActions.toggleShuffle()}
                      >
                        <Shuffle className="size-6" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      </Tooltip>
                      <Tooltip label={songs("addToPlaylist")}>
                      <button
                        type="button"
                        className={iconClass}
                        aria-label={songs("addToPlaylist")}
                        onClick={() => openPlaylistPicker(song)}
                      >
                        <ListMusic className="size-6" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      </Tooltip>
                      <Tooltip label={t("share")}>
                      <button type="button" className={iconClass} aria-label={t("share")} onClick={() => void share()}>
                        <Share2 className="size-6" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      </Tooltip>
                      <Button
                        variant="secondary"
                        disabled={song.upcoming || song.formats.length === 0}
                        onClick={() => {
                          onOpenChange(false);
                          openCheckout(song);
                        }}
                      >
                        {songs("buy")}
                      </Button>
                    </div>

                    {player.error ? <p className="text-center text-error">{t("error")}</p> : null}
                  </div>

                  <div className="flex flex-col gap-1 lg:pt-4">
                    <h3 className="type-h3">{t("queue")}</h3>
                    <ol className="flex flex-col">
                      {player.queue.map((entry, index) => {
                        const current = index === player.index;
                        return (
                          <li key={`${entry.id}-${index}`} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => playerActions.playQueueItem(index)}
                              className={cn(
                                "flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-input px-2 text-left transition-colors duration-150 hover:bg-raised active:bg-surface",
                                current && "text-accent-hover",
                              )}
                            >
                              {current ? <EqIcon playing={player.playing} /> : <span className="type-numbers w-4 text-soft">{index + 1}</span>}
                              <span className="truncate font-heading font-medium">{entry.title}</span>
                            </button>
                            {current ? null : (
                              <Tooltip label={t("remove")}>
                              <button
                                type="button"
                                className="flex size-10 shrink-0 items-center justify-center rounded-pill text-soft hover:bg-raised hover:text-ink active:bg-surface"
                                aria-label={`${t("remove")}: ${entry.title}`}
                                onClick={() => playerActions.removeFromQueue(index)}
                              >
                                <X className="size-5" strokeWidth={1.5} aria-hidden="true" />
                              </button>
                              </Tooltip>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </div>
              </m.div>
            </RadixDialog.Content>
          </RadixDialog.Portal>
        ) : null}
      </AnimatePresence>
    </RadixDialog.Root>
  );
}
