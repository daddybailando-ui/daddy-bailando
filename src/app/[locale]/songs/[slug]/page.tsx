import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { CheckoutNotice } from "@/components/checkout/CheckoutNotice";
import { CoverPlay } from "@/components/song/CoverPlay";
import { ListenBuyPanel, type PanelPlatform } from "@/components/song/ListenBuyPanel";
import { SongPlayerBlock } from "@/components/song/SongPlayerBlock";
import { SongViewTracker } from "@/components/song/SongViewTracker";
import { StickyBuyBar } from "@/components/song/StickyBuyBar";
import { VersionSwitcher } from "@/components/song/VersionSwitcher";
import { YouTubeBlock } from "@/components/song/YouTubeBlock";
import { NotifyForm } from "@/components/forms/NotifyForm";
import { PlayableSongCard } from "@/components/player/PlayableSong";
import { Chip } from "@/components/ui/Chip";
import { Breadcrumb } from "@/components/ui/Misc";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { Link, redirect } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { albumsForSong } from "@/lib/data/collections";
import { getRelatedSongs, getSongPage } from "@/lib/data/song-page";
import { formatDuration } from "@/lib/money";
import { languageName } from "@/lib/language";
import { pageAlternates } from "@/lib/site-paths";
import {
  absoluteUrl,
  ARTIST_NAME,
  breadcrumbJsonLd,
  jsonLdString,
  localePath,
  shareImageUrl,
  songJsonLd,
} from "@/lib/seo";
import { getSiteSettings } from "@/lib/settings";
import { SOCIAL_ORDER } from "@/lib/social";
import type { SongDetail, SongSummary } from "@/lib/types";

type Props = { params: Promise<{ locale: string; slug: string }> };

// Song pages are built on first visit and rebuilt on publish (PRD section 6, lib/revalidate.ts).
// Static on purpose: without this, production answers 500 (DYNAMIC_SERVER_USAGE) because a request
// header is read while the page is built on first visit. The page uses no cookies or search
// parameters, and the language comes from the route, so nothing is lost (decision 40).
export const dynamic = "force-static";
export function generateStaticParams() {
  return [];
}

function summaryOf(song: SongDetail): SongSummary {
  return {
    id: song.id,
    slug: song.slug,
    catalogueId: song.catalogueId,
    title: song.title,
    style: song.style,
    mood: song.mood,
    language: song.language,
    year: song.year,
    lengthSeconds: song.lengthSeconds,
    coverKey: song.coverKey,
    priceCents: song.priceCents,
    formats: song.formats,
    versionLabel: song.versionLabel,
    versionCount: song.versionCount,
    releaseAt: song.releaseAt,
    upcoming: song.upcoming,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const lookup = await getSongPage(slug);
  if (lookup.kind !== "found") return { robots: { index: false, follow: true } };

  const { song } = lookup;
  const [t, settings] = await Promise.all([getTranslations({ locale, namespace: "song" }), getSiteSettings()]);
  const title = song.versionLabel ? `${song.title} (${song.versionLabel})` : song.title;
  const description = t("metaDescription", { title: song.title, style: song.style, year: song.year });
  const image = shareImageUrl(settings.siteUrl, song);
  const url = absoluteUrl(settings.siteUrl, localePath(locale, `/songs/${song.slug}`));

  return {
    title,
    description,
    alternates: pageAlternates(settings.siteUrl, locale, `/songs/${song.slug}`),
    openGraph: {
      type: "music.song",
      url,
      title,
      description,
      siteName: ARTIST_NAME,
      images: [{ url: image, width: 1200, height: 630, alt: song.title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="measure flex flex-col gap-4 text-lg leading-relaxed text-ink">
      {text
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .filter(Boolean)
        .map((block, index) => (
          <p key={index} className="whitespace-pre-line">
            {block}
          </p>
        ))}
    </div>
  );
}

export default async function SongPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const lookup = await getSongPage(slug);
  // FR-SONG-14: a removed song goes back to the library; an unpublished one shows the not-available page.
  if (lookup.kind === "removed") redirect({ href: "/songs", locale });
  if (lookup.kind === "unavailable") notFound();
  if (lookup.kind !== "found") notFound();

  const { song } = lookup;
  const summary = summaryOf(song);
  const [t, format, settings, related, albums] = await Promise.all([
    getTranslations("song"),
    getFormatter(),
    getSiteSettings(),
    getRelatedSongs(song),
    albumsForSong(song.id),
  ]);

  const pageUrl = absoluteUrl(settings.siteUrl, localePath(locale, `/songs/${song.slug}`));
  const shortUrl = song.shortCode ? absoluteUrl(settings.siteUrl, `/s/${song.shortCode}`) : null;
  const releaseDate = song.releaseAt
    ? format.dateTime(new Date(song.releaseAt), { dateStyle: "long", timeZone: "UTC" })
    : null;

  // FR-SONG-18: the song's own links, or the artist links from settings, so there is always one.
  const artistLinks: PanelPlatform[] = SOCIAL_ORDER.flatMap((key) => {
    const url = settings.social[key];
    return url ? [{ platform: key, url }] : [];
  });
  const platforms = song.platformLinks.length > 0 ? song.platformLinks : artistLinks;

  const creditsLine = song.credits.map((credit) => `${credit.role}: ${credit.name}`).join(" · ");

  const tabs: TabItem[] = [];
  if (song.story) tabs.push({ value: "story", label: t("tabStory"), content: <Paragraphs text={song.story} /> });
  if (song.lyrics?.trim()) {
    tabs.push({
      value: "lyrics",
      label: t("tabLyrics"),
      content: <p className="measure whitespace-pre-line text-lg leading-relaxed text-ink">{song.lyrics}</p>,
    });
  }
  tabs.push({
    value: "credits",
    label: t("tabCredits"),
    content: (
      <div className="flex flex-col gap-6">
        {song.credits.length > 0 ? (
          <table className="w-full max-w-xl text-left">
            <caption className="sr-only">{t("tabCredits")}</caption>
            <thead>
              <tr className="border-b border-line text-sm text-soft">
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t("creditRole")}
                </th>
                <th scope="col" className="py-2 font-medium">
                  {t("creditName")}
                </th>
              </tr>
            </thead>
            <tbody>
              {song.credits.map((credit, index) => (
                <tr key={`${credit.role}-${index}`} className="border-b border-line">
                  <td className="py-3 pr-4 text-soft">{credit.role}</td>
                  <td className="py-3 text-ink">{credit.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <dl className="grid max-w-xl grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
          {song.productionType ? (
            <>
              <dt className="text-soft">{t("production")}</dt>
              <dd className="text-ink">{song.productionType}</dd>
            </>
          ) : null}
          {song.isrc ? (
            <>
              <dt className="text-soft">{t("isrc")}</dt>
              <dd className="type-numbers text-ink">{song.isrc}</dd>
            </>
          ) : null}
          <dt className="text-soft">{t("catalogueId")}</dt>
          <dd className="type-numbers text-ink">{song.catalogueId}</dd>
          {releaseDate ? (
            <>
              <dt className="text-soft">{t("releaseDate")}</dt>
              <dd className="text-ink">{releaseDate}</dd>
            </>
          ) : null}
        </dl>
        <p className="text-soft">{t("rightsReserved", { holder: song.rightsHolder })}</p>
      </div>
    ),
  });

  const jsonLd = songJsonLd(song, { url: pageUrl, image: shareImageUrl(settings.siteUrl, song) });
  const tags = [
    song.style,
    song.mood,
    String(song.year),
    formatDuration(song.lengthSeconds),
    languageName(song.language, locale),
  ].filter((value): value is string => Boolean(value));

  return (
    <div className="container-page flex flex-col gap-10 pb-28 pt-6 lg:gap-14 lg:pb-14 lg:pt-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString(
            breadcrumbJsonLd([
              { name: t("home"), url: absoluteUrl(settings.siteUrl, localePath(locale, "/")) },
              { name: t("songs"), url: absoluteUrl(settings.siteUrl, localePath(locale, "/songs")) },
              { name: song.title, url: pageUrl },
            ]),
          ),
        }}
      />
      <Breadcrumb
        label={t("breadcrumb")}
        items={[
          { label: t("home"), href: "/" },
          { label: t("songs"), href: "/songs" },
          { label: song.title },
        ]}
      />

      {/* FR-SHOP-17: cancelled or failed payment returns here with a clear message. */}
      <Suspense fallback={null}>
        <CheckoutNotice />
      </Suspense>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:gap-12">
        <div className="lg:sticky lg:top-[calc(var(--header-h)+24px)]">
          <CoverPlay song={summary} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-4">
            <ul aria-label={t("tags")} className="flex flex-wrap gap-2">
              {tags.map((tag, index) => (
                <li key={`${tag}-${index}`}>
                  <Chip>{tag}</Chip>
                </li>
              ))}
            </ul>
            <h1 className="type-h1">{song.title}</h1>
            {albums[0] ? (
              <p>
                <Link href={`/collections/${albums[0].slug}`} className="text-accent-hover underline-offset-4 hover:underline">
                  {t("onAlbum", { title: albums[0].title })}
                </Link>
              </p>
            ) : null}
            {creditsLine ? <p className="text-soft">{creditsLine}</p> : null}
            <p className="type-small">
              <Link
                href="/about#ai"
                className="inline-flex min-h-8 items-center rounded-input border border-line bg-raised px-3 text-soft transition-colors duration-150 hover:border-soft hover:text-ink active:bg-surface"
              >
                {t("madeWithAi")}
              </Link>
            </p>
          </div>

          <VersionSwitcher versions={song.versions} currentSlug={song.slug} />

          {song.upcoming ? (
            <section
              aria-labelledby="upcoming-title"
              className="card-surface flex flex-col gap-4 p-5 sm:p-6"
              data-testid="song-upcoming"
            >
              <div>
                <h2 id="upcoming-title" className="type-h2">
                  {t("comingSoon")}
                </h2>
                {releaseDate ? <p className="text-soft">{t("releasesOn", { date: releaseDate })}</p> : null}
              </div>
              <NotifyForm purpose="release" source={`song:${song.catalogueId}`} />
            </section>
          ) : (
            <SongPlayerBlock
              song={{ ...summary, albumTitle: albums[0]?.title ?? null }}
              previewSeconds={settings.previewSeconds}
            />
          )}

          <ListenBuyPanel
            song={summary}
            purchasable={albums.length === 0}
            cdPriceCents={song.cdPriceCents}
            cdOrdersOpen={settings.cdOrdersOpen}
            platforms={platforms}
            pageUrl={pageUrl}
            shortUrl={shortUrl}
          />
        </div>
      </div>
      {song.youtubeId ? <YouTubeBlock videoId={song.youtubeId} title={song.title} coverKey={song.coverKey} /> : null}

      <Tabs items={tabs} label={t("tabsLabel")} />

      {related.length > 0 ? (
        <section aria-labelledby="related-title" className="flex flex-col gap-6">
          <h2 id="related-title" className="type-h2">
            {t("related")}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-6">
            {related.map((item, index) => (
              <PlayableSongCard key={item.id} song={item} songs={related} locale={locale} source="song" motionIndex={index + 3} />
            ))}
          </div>
        </section>
      ) : null}

      <StickyBuyBar song={summary} purchasable={albums.length === 0} />
      <SongViewTracker catalogueId={song.catalogueId} />
    </div>
  );
}
