"use client";

import { useRef, type TouchEvent } from "react";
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
  X,
} from "lucide-react";
import { Dialog as RadixDialog, VisuallyHidden } from "radix-ui";
import { useLocale, useTranslations } from "next-intl";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { usePlaylistPicker } from "@/components/playlist/PlaylistProvider";
import { Button, Spinner } from "@/components/ui/Button";
import { Cover } from "@/components/ui/Cover";
import { EqIcon } from "@/components/ui/Misc";
import { useToast } from "@/components/ui/Toast";
import { formatDuration } from "@/lib/money";
import { playerActions } from "@/lib/player/store";
import { cn } from "@/lib/cn";
import { songHref } from "./PlayableSong";
import { usePlayer, usePlayerPosition } from "./usePlayer";
import { Waveform } from "./Waveform";

const SWIPE_DISTANCE = 72;

const iconClass =
  "flex size-12 items-center justify-center rounded-pill text-ink transition-colors duration-150 hover:bg-raised active:bg-surface disabled:cursor-not-allowed disabled:opacity-45";

/** Full-screen player (FR-PLAY-03). Swipe down closes it. */
export function PlayerSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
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
  if (!song) return null;

  const duration = player.duration > 0 ? player.duration : song.lengthSeconds;
  const repeatLabel =
    player.repeat === "one" ? t("repeatOne") : player.repeat === "all" ? t("repeatAll") : t("repeatOff");

  function onTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    if (touch) start.current = { x: touch.clientX, y: touch.clientY };
  }
  function onTouchEnd(event: TouchEvent) {
    const touch = event.changedTouches[0];
    const origin = start.current;
    start.current = null;
    if (!touch || !origin) return;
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
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-[85] bg-black/70 anim-fade" />
        <RadixDialog.Content
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="fixed inset-0 z-[90] flex flex-col overflow-y-auto bg-bg text-ink anim-sheet"
          style={{
            paddingTop: "var(--safe-top)",
            paddingBottom: "calc(24px + var(--safe-bottom))",
          }}
          aria-describedby={undefined}
        >
          <VisuallyHidden.Root>
            <RadixDialog.Title>{song.title}</RadixDialog.Title>
            <RadixDialog.Description>{t("region")}</RadixDialog.Description>
          </VisuallyHidden.Root>
          {/* FR-PLAY-15: the ad slot stays empty until Phase 3 switches ads on. */}
          <div data-ad-slot="player" hidden />

          <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-5 pt-4">
            <div className="flex justify-end">
              <RadixDialog.Close className={iconClass} aria-label={t("close")}>
                <X className="size-6" strokeWidth={1.5} aria-hidden="true" />
              </RadixDialog.Close>
            </div>

            <div className="mx-auto w-full max-w-sm">
              <Cover coverKey={song.coverKey} title={song.title} sizes="(min-width: 480px) 384px, 90vw" priority />
            </div>

            <div>
              <h2 className="type-h2">{song.title}</h2>
              <p className="type-small text-soft">
                {player.preview ? `${t("preview")} · ` : ""}
                {song.style}
              </p>
            </div>

            <Waveform
              songId={song.id}
              duration={duration}
              position={position}
              onSeek={(seconds) => playerActions.seek(seconds)}
            />
            <p className="type-numbers text-sm text-soft">
              {formatDuration(position)} / {formatDuration(duration)}
              {player.loading ? ` · ${t("buffering")}` : ""}
            </p>

            <div className="flex items-center justify-center gap-2">
              <button type="button" className={iconClass} aria-label={t("previous")} onClick={() => playerActions.previous()}>
                <SkipBack className="size-6 fill-current" strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="flex size-14 items-center justify-center rounded-pill bg-accent text-on-accent transition-colors duration-150 hover:bg-accent-hover active:bg-accent-press"
                aria-label={`${player.playing ? t("pause") : t("play")}: ${song.title}`}
                aria-pressed={player.playing}
                aria-busy={player.loading || undefined}
                onClick={() => playerActions.toggle()}
              >
                {player.loading ? (
                  <Spinner />
                ) : player.playing ? (
                  <Pause className="size-7 fill-current" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Play className="size-7 fill-current" strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>
              <button type="button" className={iconClass} aria-label={t("next")} onClick={() => playerActions.next()}>
                <SkipForward className="size-6 fill-current" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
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
              <button
                type="button"
                className={cn(iconClass, player.shuffle && "text-accent")}
                aria-label={player.shuffle ? t("shuffleOn") : t("shuffleOff")}
                aria-pressed={player.shuffle}
                onClick={() => playerActions.toggleShuffle()}
              >
                <Shuffle className="size-6" strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={iconClass}
                aria-label={songs("addToPlaylist")}
                onClick={() => openPlaylistPicker(song)}
              >
                <ListMusic className="size-6" strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button type="button" className={iconClass} aria-label={t("share")} onClick={() => void share()}>
                <Share2 className="size-6" strokeWidth={1.5} aria-hidden="true" />
              </button>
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

            <div className="flex flex-col gap-1">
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
                          "flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-input px-2 text-left transition-colors duration-150 hover:bg-raised",
                          current && "text-accent-hover",
                        )}
                      >
                        {current ? <EqIcon playing={player.playing} /> : <span className="type-numbers w-4 text-soft">{index + 1}</span>}
                        <span className="truncate font-heading font-medium">{entry.title}</span>
                      </button>
                      {current ? null : (
                        <button
                          type="button"
                          className="flex size-10 shrink-0 items-center justify-center rounded-pill text-soft hover:bg-raised hover:text-ink"
                          aria-label={`${t("remove")}: ${entry.title}`}
                          onClick={() => playerActions.removeFromQueue(index)}
                        >
                          <X className="size-5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
