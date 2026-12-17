import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AlbumTrackPurchases } from "@/components/collection/AlbumTrackPurchases";
import { PlayableSongRow } from "@/components/player/PlayableSong";
import { Cover } from "@/components/ui/Cover";
import { Breadcrumb } from "@/components/ui/Misc";
import { Link } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { isAlbumCollection, withAlbumCover } from "@/lib/catalogue/singles";
import { getPublicCollection } from "@/lib/data/collections";
import { coverShareUrl } from "@/lib/media";
import { DEFAULT_SHARE_IMAGE_PATH } from "@/lib/page-metadata";
import { pageAlternates } from "@/lib/site-paths";
import { absoluteUrl, ARTIST_NAME, breadcrumbJsonLd, jsonLdString, localePath } from "@/lib/seo";
import { getSiteSettings } from "@/lib/settings";

type Props = { params: Promise<{ locale: string; slug: string }> };

// FR-ADM-07, decision 53: collection pages are rebuilt on catalogue changes and periodically because
// the audio worker updates downloadable masters outside the request that can trigger on-demand revalidation.
export const dynamic = "force-static";
export const revalidate = 60;
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const collection = await getPublicCollection(slug);
  if (!collection) return { robots: { index: false, follow: true } };

  const [t, settings] = await Promise.all([getTranslations({ locale, namespace: "collection" }), getSiteSettings()]);
  const description = collection.description ?? t("metaDescription", { title: collection.title, count: collection.songs.length });
  const path = `/collections/${collection.slug}`;
  const alternates = pageAlternates(settings.siteUrl, locale, path);
  const image = collection.coverKey
    ? coverShareUrl(collection.coverKey)
    : absoluteUrl(settings.siteUrl, DEFAULT_SHARE_IMAGE_PATH);

  return {
    title: collection.title,
    description,
    alternates,
    openGraph: {
      type: "website",
      url: alternates.canonical,
      title: collection.title,
      description,
      siteName: ARTIST_NAME,
      images: [{ url: image, width: 1200, height: 630, alt: collection.title }],
    },
    twitter: { card: "summary_large_image", title: collection.title, description, images: [image] },
  };
}

export default async function CollectionPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const collection = await getPublicCollection(slug);
  if (!collection) notFound();

  const [t, song, settings] = await Promise.all([
    getTranslations("collection"),
    getTranslations("song"),
    getSiteSettings(),
  ]);
  const url = absoluteUrl(settings.siteUrl, localePath(locale, `/collections/${collection.slug}`));
  const album = isAlbumCollection(collection.slug);
  const tracks = album
    ? withAlbumCover(collection.coverKey, collection.songs).map((item) => ({ ...item, albumTitle: collection.title }))
    : collection.songs;

  return (
    <div className="container-page flex flex-col gap-8 pb-14 pt-6 lg:gap-12 lg:pt-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdString(
            breadcrumbJsonLd([
              { name: song("home"), url: absoluteUrl(settings.siteUrl, localePath(locale, "/")) },
              { name: song("songs"), url: absoluteUrl(settings.siteUrl, localePath(locale, "/songs")) },
              { name: collection.title, url },
            ]),
          ),
        }}
      />
      <Breadcrumb
        label={song("breadcrumb")}
        items={[
          { label: song("home"), href: "/" },
          { label: song("songs"), href: "/songs" },
          { label: collection.title },
        ]}
      />

      <header className="grid items-end gap-6 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:gap-10">
        <Cover coverKey={collection.coverKey} title={collection.title} sizes="(min-width: 640px) 260px, 80vw" priority />
        <div className="flex min-w-0 flex-col gap-3">
          <p className="type-small text-soft">{t("label")}</p>
          <h1 className="type-h1">{collection.title}</h1>
          {album ? null : (
            <p className="type-lead text-soft" data-testid="collection-song-count">
              {t("songCount", { count: collection.songs.length })}
            </p>
          )}
          {collection.description ? (
            <p className="measure whitespace-pre-line text-lg leading-relaxed text-ink">{collection.description}</p>
          ) : null}
          <p>
            <Link
              href={{ pathname: "/songs", query: { collection: collection.slug } }}
              className="inline-flex min-h-10 items-center text-accent underline-offset-4 hover:underline"
            >
              {t("viewInLibrary")}
            </Link>
          </p>
        </div>
      </header>

      {album ? (
        <AlbumTrackPurchases
          albumSlug={collection.slug}
          albumTitle={collection.title}
          tracks={tracks}
          purchasable={collection.albumPurchaseAvailable}
        />
      ) : (
        <section aria-labelledby="collection-songs" className="flex flex-col gap-3">
          <h2 id="collection-songs" className="type-h2">
            {t("songsHeading")}
          </h2>
          <ol className="flex flex-col gap-1" data-testid="collection-songs">
            {tracks.map((item, index) => (
              <li key={item.id} className="flex items-start gap-3 sm:items-center">
                <span className="type-numbers w-7 shrink-0 text-right text-soft" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <PlayableSongRow song={item} songs={tracks} locale={locale} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
