"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { PlayableSongRow } from "@/components/player/PlayableSong";
import { Button } from "@/components/ui/Button";
import { formatMoney } from "@/lib/money";
import { ALBUM_PRICE_CENTS, PURCHASE_CURRENCY } from "@/lib/shop/prices";
import type { QueuedSong } from "@/lib/types";

export function AlbumTrackPurchases({
  albumSlug,
  albumTitle,
  tracks,
  purchasable,
}: {
  albumSlug: string;
  albumTitle: string;
  tracks: ReadonlyArray<QueuedSong>;
  purchasable: boolean;
}) {
  const t = useTranslations("collection");
  const locale = useLocale();
  const { openAlbumCheckout } = useCheckout();

  return (
    <section aria-labelledby="collection-songs" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="collection-songs" className="type-h2">
          {t("songsHeading")}
        </h2>
        <Button
          size="lg"
          disabled={!purchasable}
          onClick={() => openAlbumCheckout(albumSlug, albumTitle)}
          data-testid="buy-album"
        >
          {t("buyAlbum", { price: formatMoney(ALBUM_PRICE_CENTS, locale, PURCHASE_CURRENCY) })}
        </Button>
      </div>
      {!purchasable ? (
        <p role="status" className="rounded-input border border-line bg-raised px-4 py-3 text-soft">
          {t("albumUnavailable")}
        </p>
      ) : null}
      <ol className="flex flex-col gap-1" data-testid="collection-songs">
        {tracks.map((track, index) => (
          <li key={track.id} className="flex flex-wrap items-center gap-2">
            <span className="type-numbers w-7 shrink-0 text-right text-soft" aria-hidden="true">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <PlayableSongRow song={track} songs={tracks} locale={locale} hidePurchase />
            </div>
          </li>
        ))}
      </ol>
      <p className="type-small text-soft">{t("previewNote")}</p>
    </section>
  );
}
