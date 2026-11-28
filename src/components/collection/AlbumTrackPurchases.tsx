"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { CheckoutItem, VatMode } from "@/components/checkout/CheckoutProvider";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { PlayableSongRow } from "@/components/player/PlayableSong";
import { Button } from "@/components/ui/Button";
import { Checkbox, Select } from "@/components/ui/Field";
import { PriceTag } from "@/components/ui/Misc";
import { computeTotals } from "@/lib/shop/pricing";
import type { SongFormat, SongSummary } from "@/lib/types";

type AlbumTrack = SongSummary & { purchaseAvailable: boolean };

export function AlbumTrackPurchases({
  tracks,
  locale,
  vat,
}: {
  tracks: ReadonlyArray<AlbumTrack>;
  locale: string;
  vat: VatMode;
}) {
  const t = useTranslations("collection");
  const songT = useTranslations("song");
  const { openCheckoutMany } = useCheckout();
  const availableTracks = useMemo(() => tracks.filter((track) => track.purchaseAvailable), [tracks]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [formats, setFormats] = useState<Record<string, SongFormat>>(() =>
    tracks.reduce<Record<string, SongFormat>>((result, track) => {
      const format = track.formats[0];
      if (format) result[track.id] = format;
      return result;
    }, {}),
  );

  const selectedItems = tracks.flatMap((song): CheckoutItem[] => {
    if (!selectedIds.has(song.id) || !song.purchaseAvailable) return [];
    const format = formats[song.id] ?? song.formats[0];
    return format ? [{ song, format }] : [];
  });
  const selectedTotal = selectedItems.reduce(
    (total, item) => total + computeTotals(item.song.priceCents, vat.ratePercent, vat.includesVat).totalCents,
    0,
  );
  const unavailableCount = tracks.length - availableTracks.length;

  function setSelected(songId: string, checked: boolean) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(songId);
      else next.delete(songId);
      return next;
    });
  }

  function setFormat(songId: string, format: SongFormat) {
    setFormats((current) => ({ ...current, [songId]: format }));
  }

  return (
    <section aria-labelledby="collection-songs" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="collection-songs" className="type-h2">
            {t("songsHeading")}
          </h2>
          <p className="type-small text-soft">{t("purchaseHint")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {selectedItems.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="type-small text-soft">{t("selectedTotal")}</span>
              <PriceTag cents={selectedTotal} locale={locale} />
              <Button
                size="md"
                onClick={() => openCheckoutMany(selectedItems)}
                data-testid="buy-selected-tracks"
              >
                {t("buySelected")}
              </Button>
            </div>
          ) : null}
          <Button
            variant="secondary"
            size="md"
            disabled={availableTracks.length === 0}
            onClick={() =>
              openCheckoutMany(
                availableTracks.flatMap((song) => {
                  const format = formats[song.id] ?? song.formats[0];
                  return format ? [{ song, format }] : [];
                }),
              )
            }
            data-testid="buy-all-tracks"
          >
            {t("buyAll")}
          </Button>
        </div>
      </div>

      {unavailableCount > 0 ? (
        <p role="status" className="rounded-input border border-line bg-raised px-4 py-3 text-soft">
          {t("unavailableTracks", { count: unavailableCount })}
        </p>
      ) : null}

      <ol className="flex flex-col gap-1" data-testid="collection-songs">
        {tracks.map((track, index) => {
          const format = formats[track.id] ?? track.formats[0];
          return (
            <li key={track.id} className="flex flex-wrap items-center gap-2">
              <span className="type-numbers w-7 shrink-0 text-right text-soft" aria-hidden="true">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <PlayableSongRow
                  song={track}
                  songs={tracks}
                  locale={locale}
                  purchaseAvailable={track.purchaseAvailable}
                />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Checkbox
                  checked={selectedIds.has(track.id)}
                  disabled={!track.purchaseAvailable}
                  onCheckedChange={(checked) => setSelected(track.id, checked)}
                  label={
                    <span className="sr-only">
                      {track.purchaseAvailable
                        ? t("selectTrack", { title: track.title })
                        : t("unavailableTrack")}
                    </span>
                  }
                />
                {track.purchaseAvailable && format ? (
                  <>
                    {track.formats.length > 1 ? (
                      <Select
                        aria-label={t("formatForSong", { title: track.title })}
                        value={format}
                        onChange={(event) => setFormat(track.id, event.target.value as SongFormat)}
                        className="min-h-10 w-28 text-sm"
                      >
                        {track.formats.map((value) => (
                          <option key={value} value={value}>
                            {songT(`formats.${value}`)}
                          </option>
                        ))}
                      </Select>
                    ) : null}
                    <PriceTag cents={track.priceCents} locale={locale} className="shrink-0" />
                  </>
                ) : (
                  <span className="type-small text-soft">{t("unavailableTrack")}</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
