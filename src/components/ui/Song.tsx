"use client";

import { ListMusic, ListPlus, ListStart, Pause, Play, ShoppingCart } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { cardGlowVariants, cardVariants, iconSwapVariants } from "@/lib/motion";
import { Spinner } from "./Button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/money";
import type { SongSummary } from "@/lib/types";
import { Cover } from "./Cover";
import { Highlight } from "./Highlight";
import { EqIcon, PriceTag } from "./Misc";
import { Tooltip } from "./Tooltip";

export type SongLabels = {
  play: string;
  pause: string;
  addToQueue: string;
  playNext: string;
  addToPlaylist: string;
  buy: string;
  addToCart: string;
  upcoming: string;
  versions: (count: number) => string;
};

export type SongActions = {
  active: boolean;
  playing: boolean;
  loading?: boolean;
  onPlay: () => void;
  onQueue: () => void;
  onPlayNext: () => void;
  onPlaylist: () => void;
  onBuy: () => void;
  onAddToCart: () => void;
  buyDisabled?: boolean;
};

type SongViewProps = {
  song: SongSummary;
  locale: string;
  labels: SongLabels;
  actions: SongActions;
  priority?: boolean;
  /** Search words to mark in the title (FR-LIB-02). */
  highlight?: string;
  /** Album track rows are previews only; albums are purchased as one product. */
  hidePurchase?: boolean;
  className?: string;
};

/** Round play button. On touch it is always visible; on hover devices it fades in (DS-07). */
export function PlayButton({
  playing,
  active,
  loading = false,
  label,
  hint,
  onClick,
  size = "md",
  className,
}: {
  playing: boolean;
  active: boolean;
  loading?: boolean;
  label: string;
  hint?: string;
  onClick: () => void;
  size?: "md" | "lg";
  className?: string;
}) {
  const Icon = active && playing ? Pause : Play;
  return (
    <Tooltip label={hint ?? label}>
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active && playing}
      aria-busy={loading || undefined}
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-pill bg-accent text-on-accent",
        size === "lg" ? "size-16" : "size-12",
        "transition-colors duration-150 hover:bg-accent-hover active:bg-accent-press",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
    >
      {active && playing ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 48 48"
          className="pointer-events-none absolute inset-0 size-full -rotate-90 text-on-accent"
        >
          <circle
            cx="24"
            cy="24"
            r="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="138.23"
            style={{ strokeDashoffset: "calc(138.23 * (1 - var(--play-progress, 0)))" }}
          />
        </svg>
      ) : null}
      {loading ? (
        <Spinner />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <m.span
            key={active && playing ? "pause" : "play"}
            variants={iconSwapVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="flex"
          >
            <Icon className="size-6 fill-current" strokeWidth={1.5} aria-hidden="true" />
          </m.span>
        </AnimatePresence>
      )}
    </button>
    </Tooltip>
  );
}

export function SongCard({
  song,
  locale,
  labels,
  actions,
  priority,
  highlight: highlightQuery,
  className,
}: SongViewProps) {
  const href = `/songs/${song.slug}`;
  const badge =
    "rounded-input bg-bg/75 px-2 py-0.5 text-xs font-medium text-ink backdrop-blur-sm type-numbers";
  return (
    <m.article
      className={cn("card-interactive group relative flex h-full flex-col gap-3 p-2 sm:p-3", className)}
      variants={cardVariants}
      initial="rest"
      whileHover="hover"
      whileTap="tap"
    >
      {/* Soft orange glow behind the card; only its opacity changes. */}
      <m.span
        aria-hidden="true"
        variants={cardGlowVariants}
        className="pointer-events-none absolute inset-0 rounded-card shadow-[0_8px_36px_var(--glow-strong)]"
      />
      <div className="relative overflow-hidden rounded-input">
        <Link href={href} tabIndex={-1} aria-hidden="true" className="block">
          <div className="card-zoom">
            <Cover coverKey={song.coverKey} title={song.title} priority={priority} className="rounded-input" />
          </div>
        </Link>
        <span className={cn(badge, "pointer-events-none absolute left-2 top-2 max-w-[70%] truncate")}>
          {song.style}
        </span>
        <span className={cn(badge, "pointer-events-none absolute right-2 top-2")}>
          {formatDuration(song.lengthSeconds)}
        </span>
        <div className="absolute bottom-2 left-2">
          <PlayButton
            active={actions.active}
            playing={actions.playing}
            loading={actions.loading}
            label={`${actions.active && actions.playing ? labels.pause : labels.play}: ${song.title}`}
            hint={actions.active && actions.playing ? labels.pause : labels.play}
            onClick={actions.onPlay}
            className="disc-glow"
          />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1 px-1">
        <h3 className="type-h3 flex items-start gap-2">
          {actions.active ? <EqIcon playing={actions.playing} className="mt-1.5 shrink-0" /> : null}
          <Link
            href={href}
            className={cn("hover:underline", actions.active ? "text-accent-hover" : "text-ink")}
          >
            <Highlight text={song.title} query={highlightQuery} />
          </Link>
        </h3>
        {song.versionCount > 1 ? (
          <p className="type-small text-soft">{labels.versions(song.versionCount)}</p>
        ) : null}
      </div>
      {song.upcoming ? (
        <p className="type-small px-1 text-soft">{labels.upcoming}</p>
      ) : (
        <div className="flex flex-col gap-2 border-t border-line pt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 px-1">
            <PriceTag cents={song.priceCents} locale={locale} className="text-base sm:text-lg" />
            <Tooltip label={labels.addToCart}>
            <button
              type="button"
              onClick={actions.onAddToCart}
              aria-label={`${labels.addToCart}: ${song.title}`}
              disabled={actions.buyDisabled || song.formats.length === 0}
              className="flex size-10 items-center justify-center rounded-input text-soft transition-colors duration-150 hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ShoppingCart className="size-5" strokeWidth={1.5} aria-hidden="true" />
            </button>
            </Tooltip>
            <button
              type="button"
              onClick={actions.onBuy}
              aria-label={`${labels.buy}: ${song.title}`}
              disabled={actions.buyDisabled}
              className="min-h-10 rounded-input border border-accent px-3 font-heading sm:px-4 text-[0.9375rem] font-medium text-accent-hover transition-colors duration-150 hover:bg-accent hover:text-on-accent active:bg-accent-press active:text-on-accent disabled:cursor-not-allowed disabled:opacity-45"
            >
              {labels.buy}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <QueueButtons song={song} labels={labels} actions={actions} />
          </div>
        </div>
      )}
    </m.article>
  );
}

export function SongRow({
  song,
  locale,
  labels,
  actions,
  highlight: highlightQuery,
  hidePurchase = false,
  className,
}: SongViewProps) {
  const href = `/songs/${song.slug}`;
  return (
    <article
      className={cn(
        "flex w-full min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-card border border-line bg-surface p-2 transition-colors duration-150",
        "hover:border-glow-strong hover:bg-raised",
        actions.active && "border-accent bg-accent-tint",
        className,
      )}
    >
      <div className="relative size-16 shrink-0 sm:size-20">
        <Cover coverKey={song.coverKey} title={song.title} sizes="80px" className="rounded-input" />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 sm:hidden">
          <PlayButton
            active={actions.active}
            playing={actions.playing}
            loading={actions.loading}
            label={`${actions.active && actions.playing ? labels.pause : labels.play}: ${song.title}`}
            hint={actions.active && actions.playing ? labels.pause : labels.play}
            onClick={actions.onPlay}
            className="size-10"
          />
        </span>
      </div>
      <span className="hidden sm:contents">
        <PlayButton
          active={actions.active}
          playing={actions.playing}
          loading={actions.loading}
          label={`${actions.active && actions.playing ? labels.pause : labels.play}: ${song.title}`}
          hint={actions.active && actions.playing ? labels.pause : labels.play}
          onClick={actions.onPlay}
          className="size-12 shrink-0"
        />
      </span>
      <div className="min-w-0 flex-1 sm:min-w-[9rem]">
        <h3 className="flex items-center gap-2 font-heading text-lg font-semibold leading-tight">
          {actions.active ? <EqIcon playing={actions.playing} /> : null}
          <Link
            href={href}
            className={cn("truncate hover:underline", actions.active ? "text-accent-hover" : "text-ink")}
          >
            <Highlight text={song.title} query={highlightQuery} />
          </Link>
        </h3>
        <p className="type-small truncate text-soft">
          {song.style} · {formatDuration(song.lengthSeconds)}
          {song.versionCount > 1 ? ` · ${labels.versions(song.versionCount)}` : ""}
        </p>
      </div>
      {song.upcoming ? (
        <span className="type-small ml-auto text-soft">{labels.upcoming}</span>
      ) : hidePurchase ? (
        <div className="flex w-full items-center justify-end sm:ml-auto sm:w-auto">
          <QueueButtons song={song} labels={labels} actions={actions} compact />
        </div>
      ) : (
        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 sm:ml-auto sm:w-auto sm:flex-nowrap sm:justify-end">
          <PriceTag cents={song.priceCents} locale={locale} className="order-1 shrink-0 sm:order-none" />
          <div className="order-3 flex w-full items-center justify-between sm:order-none sm:w-auto sm:justify-end sm:gap-1">
          <QueueButtons song={song} labels={labels} actions={actions} compact />
          <Tooltip label={labels.addToCart}>
          <button
            type="button"
            onClick={actions.onAddToCart}
            aria-label={`${labels.addToCart}: ${song.title}`}
            disabled={actions.buyDisabled || song.formats.length === 0}
            className="flex size-10 shrink-0 items-center justify-center rounded-input text-soft transition-colors duration-150 hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ShoppingCart className="size-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
          </Tooltip>
          </div>
          <button
            type="button"
            onClick={actions.onBuy}
            aria-label={`${labels.buy}: ${song.title}`}
            disabled={actions.buyDisabled}
            className="order-2 min-h-10 shrink-0 rounded-input border border-accent px-3 font-heading text-[0.9375rem] font-medium text-accent-hover transition-colors duration-150 hover:bg-accent hover:text-on-accent active:bg-accent-press active:text-on-accent disabled:cursor-not-allowed disabled:opacity-45 sm:order-none sm:px-4"
          >
            {labels.buy}
          </button>
        </div>
      )}
    </article>
  );
}

function QueueButtons({
  song,
  labels,
  actions,
  compact = false,
}: {
  song: SongSummary;
  labels: SongLabels;
  actions: SongActions;
  compact?: boolean;
}) {
  const className = cn(
    "flex size-12 items-center justify-center rounded-pill text-soft transition-colors duration-150",
    "hover:bg-raised hover:text-ink active:bg-surface",
    "disabled:cursor-not-allowed disabled:opacity-45",
    compact && "shrink-0",
  );
  return (
    <>
      <Tooltip label={labels.playNext}>
      <button
        type="button"
        onClick={actions.onPlayNext}
        aria-label={`${labels.playNext}: ${song.title}`}
        className={className}
      >
        <ListStart className="size-6" strokeWidth={1.5} aria-hidden="true" />
      </button>
      </Tooltip>
      <Tooltip label={labels.addToQueue}>
      <button
        type="button"
        onClick={actions.onQueue}
        aria-label={`${labels.addToQueue}: ${song.title}`}
        className={className}
      >
        <ListPlus className="size-6" strokeWidth={1.5} aria-hidden="true" />
      </button>
      </Tooltip>
      <Tooltip label={labels.addToPlaylist}>
      <button
        type="button"
        onClick={actions.onPlaylist}
        aria-label={`${labels.addToPlaylist}: ${song.title}`}
        className={className}
      >
        <ListMusic className="size-6" strokeWidth={1.5} aria-hidden="true" />
      </button>
      </Tooltip>
    </>
  );
}
