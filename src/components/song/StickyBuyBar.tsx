"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePlayer } from "@/components/player/usePlayer";
import { Button } from "@/components/ui/Button";
import { PriceTag } from "@/components/ui/Misc";
import type { SongSummary } from "@/lib/types";
import { useBuy } from "./useBuy";

/**
 * On phones, a bar above the mini player with the price and one Buy button (FR-SONG-11).
 * It follows the player bar: `--player-space` is the height of the mini player, or zero.
 */
export function StickyBuyBar({ song, purchasable = true }: { song: SongSummary; purchasable?: boolean }) {
  const t = useTranslations("song");
  const locale = useLocale();
  const player = usePlayer();
  const { buy } = useBuy(song);
  const format = song.formats[0];
  if (!purchasable || song.upcoming || !format) return null;
  const playerShown = player.index >= 0;

  return (
    <div
      data-testid="sticky-buy-bar"
      data-sticky-bar=""
      className="fixed inset-x-0 z-[70] border-t border-line bg-surface lg:hidden"
      style={{
        bottom: "var(--player-space)",
        paddingBottom: playerShown ? undefined : "var(--safe-bottom)",
      }}
    >
      <div className="container-page flex min-h-16 items-center justify-between gap-4 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm text-soft">{song.title}</p>
          <PriceTag cents={song.priceCents} locale={locale} className="text-lg" />
        </div>
        <Button size="lg" onClick={() => buy(format)}>
          {t("buy")}
        </Button>
      </div>
    </div>
  );
}
