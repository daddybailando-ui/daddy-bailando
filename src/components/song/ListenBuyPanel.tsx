"use client";

import { ListMusic, ShoppingCart } from "lucide-react";
import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePlaylistPicker } from "@/components/playlist/PlaylistProvider";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { PlatformIcon } from "@/components/shell/PlatformIcon";
import { Button } from "@/components/ui/Button";
import { FormField, Select } from "@/components/ui/Field";
import { PriceTag } from "@/components/ui/Misc";
import { trackEvent } from "@/lib/analytics";
import { useToast } from "@/components/ui/Toast";
import { SOCIAL_ORDER, type SocialKey } from "@/lib/social";
import type { SongFormat, SongSummary } from "@/lib/types";
import { ShareButton } from "./ShareButton";
import { useBuy } from "./useBuy";

export type PanelPlatform = { platform: string; url: string };

type ListenBuyPanelProps = {
  song: SongSummary;
  purchasable?: boolean;
  /** Shown only when CD orders are on (FR-SONG-05). */
  cdPriceCents: number | null;
  cdOrdersOpen: boolean;
  platforms: ReadonlyArray<PanelPlatform>;
  pageUrl: string;
  shortUrl: string | null;
};

function isSocialKey(value: string): value is SocialKey {
  return (SOCIAL_ORDER as readonly string[]).includes(value);
}

function Row({
  title,
  hint,
  children,
  featured = false,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  /** The main offer: a tinted block with the controls under the heading. */
  featured?: boolean;
}) {
  return (
    <li
      className={
        featured
          ? "mb-4 flex flex-col gap-4 rounded-input border border-glow-strong bg-accent-tint p-4"
          : "flex flex-col gap-3 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <div className="min-w-0">
        <h3 className="type-h3">{title}</h3>
        {hint ? <p className="type-small text-soft">{hint}</p> : null}
      </div>
      <div className={featured ? "flex flex-wrap items-center justify-between gap-3" : "flex flex-wrap items-center gap-3"}>
        {children}
      </div>
    </li>
  );
}

/** Panel "Listen, buy and licence" (FR-SONG-05). */
export function ListenBuyPanel({
  song,
  purchasable = true,
  cdPriceCents,
  cdOrdersOpen,
  platforms,
  pageUrl,
  shortUrl,
}: ListenBuyPanelProps) {
  const t = useTranslations("song");
  const names = useTranslations("platforms");
  const locale = useLocale();
  const formatId = useId();
  const firstFormat = song.formats[0];
  const [format, setFormat] = useState<SongFormat | undefined>(firstFormat);
  const { buy } = useBuy(song);
  const { addToCart } = useCheckout();
  const toast = useToast();
  const { openPlaylistPicker } = usePlaylistPicker();
  const canBuy = purchasable && !song.upcoming && format !== undefined;

  return (
    <section aria-labelledby="listen-buy-title" className="card-surface p-5 sm:p-6">
      <h2 id="listen-buy-title" className="type-h2 mb-4">
        {t("panelTitle")}
      </h2>
      <ul className="flex flex-col">
        {canBuy ? (
          <Row title={t("downloadMaster")} hint={t("downloadHint")} featured>
            {song.formats.length > 1 ? (
              <FormField label={t("format")} htmlFor={formatId} className="sm:flex-row sm:items-center sm:gap-2">
                <Select
                  id={formatId}
                  value={format}
                  onChange={(event) => setFormat(event.target.value as SongFormat)}
                  className="min-w-32"
                >
                  {song.formats.map((value) => (
                    <option key={value} value={value}>
                      {t(`formats.${value}`)}
                    </option>
                  ))}
                </Select>
              </FormField>
            ) : null}
            <div className="ml-auto flex items-center gap-4">
              <PriceTag cents={song.priceCents} locale={locale} className="text-2xl" />
              <Button
                variant="secondary"
                size="lg"
                disabled={!format}
                onClick={() => {
                  if (!format) return;
                  addToCart(song, format);
                  toast.show(t("addedToCart"), "success");
                }}
              >
                <ShoppingCart className="size-5" strokeWidth={1.5} aria-hidden="true" />
                {t("addToCart")}
              </Button>
              <Button size="lg" onClick={() => format && buy(format)}>
                {t("buy")}
              </Button>
            </div>
          </Row>
        ) : null}

        {cdOrdersOpen && cdPriceCents !== null ? (
          <Row title={t("orderCd")} hint={t("cdHint")}>
            <PriceTag cents={cdPriceCents} locale={locale} className="text-lg" />
            <Button variant="secondary" size="lg" href={`/contact?topic=cd&song=${encodeURIComponent(song.slug)}`}>
              {t("orderCd")}
            </Button>
          </Row>
        ) : null}

        <Row title={t("licence")} hint={t("licenceHint")}>
          <Button variant="secondary" size="lg" href={`/for-singers-and-radio?song=${encodeURIComponent(song.slug)}#licence-request`}>
            {t("licenceCta")}
          </Button>
        </Row>

        {platforms.length > 0 ? (
          <Row title={t("listenElsewhere")}>
            {platforms.map((link) => {
              const label = isSocialKey(link.platform) ? names(link.platform) : link.platform;
              return (
                <Button
                  key={`${link.platform}-${link.url}`}
                  href={link.url}
                  external
                  variant="secondary"
                  onClick={() => trackEvent("platform_link_clicked", { platform: link.platform, song: song.catalogueId })}
                >
                  <PlatformIcon platform={isSocialKey(link.platform) ? link.platform : "hearthis"} className="size-5" />
                  {label}
                </Button>
              );
            })}
          </Row>
        ) : null}

        {!song.upcoming ? (
          <Row title={t("playlistRow")} hint={t("playlistHint")}>
            <Button variant="secondary" size="lg" onClick={() => openPlaylistPicker(song)}>
              <ListMusic className="size-5" strokeWidth={1.5} aria-hidden="true" />
              {t("addToPlaylist")}
            </Button>
          </Row>
        ) : null}

        <Row title={t("shareRow")}>
          <ShareButton
            title={song.title}
            slug={song.slug}
            catalogueId={song.catalogueId}
            pageUrl={pageUrl}
            shortUrl={shortUrl}
          />
        </Row>
      </ul>
    </section>
  );
}
