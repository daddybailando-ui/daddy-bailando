"use client";

import { useTranslations } from "next-intl";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { usePlaylistPicker } from "@/components/playlist/PlaylistProvider";
import { Reveal } from "@/components/motion/Reveal";
import { SongCard, SongRow, type SongLabels } from "@/components/ui/Song";
import { useToast } from "@/components/ui/Toast";
import { playerActions, type PlaySource } from "@/lib/player/store";
import type { SongSummary } from "@/lib/types";
import { usePlayer } from "./usePlayer";

type PlayableProps = {
  song: SongSummary;
  /** When set, playing this song queues the whole list in order (FR-PLAY-05). */
  songs?: ReadonlyArray<SongSummary>;
  locale: string;
  source?: PlaySource;
  priority?: boolean;
  /** Search words to mark in the title. */
  highlight?: string;
  /** Position in the list: staggers the entrance when the card scrolls into view. */
  motionIndex?: number;
};

function useSongBindings({ song, songs, source = "other" }: PlayableProps) {
  const t = useTranslations("songs");
  const toast = useToast();
  const { openCheckout } = useCheckout();
  const { openPlaylistPicker } = usePlaylistPicker();
  const player = usePlayer();
  const current = player.queue[player.index];
  const active = current?.id === song.id;

  const labels: SongLabels = {
    play: t("play"),
    pause: t("pause"),
    addToQueue: t("addToQueue"),
    playNext: t("playNext"),
    addToPlaylist: t("addToPlaylist"),
    buy: t("buy"),
    upcoming: t("upcoming"),
    versions: (count) => t("versions", { count }),
  };

  return {
    labels,
    actions: {
      active,
      playing: active && player.playing,
      loading: active && player.loading,
      onPlay: () => playerActions.playSong(song, songs, source),
      onQueue: () => {
        playerActions.addToQueue(song);
        toast.show(t("addedToQueue"), "success");
      },
      onPlayNext: () => {
        playerActions.playNext(song);
        toast.show(t("playingNext"), "success");
      },
      onPlaylist: () => openPlaylistPicker(song),
      onBuy: () => openCheckout(song),
    },
  };
}

export function songHref(locale: string, slug: string): string {
  const prefix = locale === "en" ? "" : `/${locale}`;
  return `${prefix}/songs/${slug}`;
}

export function PlayableSongCard(props: PlayableProps) {
  const { labels, actions } = useSongBindings(props);
  return (
    <Reveal index={props.motionIndex} className="h-full">
      <SongCard
        song={props.song}
        locale={props.locale}
        labels={labels}
        actions={actions}
        priority={props.priority}
        highlight={props.highlight}
      />
    </Reveal>
  );
}

export function PlayableSongRow(props: PlayableProps) {
  const { labels, actions } = useSongBindings(props);
  return (
    <SongRow
      song={props.song}
      locale={props.locale}
      labels={labels}
      actions={actions}
      highlight={props.highlight}
    />
  );
}
