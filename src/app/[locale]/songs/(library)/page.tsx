import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AlbumCard } from "@/components/ui/AlbumCard";
import { LibraryControls } from "@/components/library/LibraryControls";
import { LibraryProvider } from "@/components/library/LibraryProvider";
import { LibraryResults } from "@/components/library/LibraryResults";
import { LibrarySidebar } from "@/components/library/LibrarySidebar";
import { SongGridSkeleton } from "@/components/library/SongGridSkeleton";
import { pageMetadata } from "@/lib/page-metadata";
import { absoluteUrl, breadcrumbJsonLd, jsonLdString, localePath } from "@/lib/seo";
import { getSiteSettings } from "@/lib/settings";
import { searchAlbums, searchSongs, getLibraryFacets } from "@/lib/data/songs-public";
import { PAGE_SIZE, activeFilterCount, parseLibraryQuery, toQueryString, type LibraryQuery } from "@/lib/library/params";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const query = parseLibraryQuery(await searchParams);
  const t = await getTranslations({ locale, namespace: "library" });
  const filtered = query.q !== "" || activeFilterCount(query) > 0 || query.sort !== "newest";
  // Search and filter views are for visitors; the plain catalogue is what search engines list.
  return pageMetadata({
    locale,
    path: "/songs",
    title: t("metaTitle"),
    description: t("metaDescription"),
    index: !filtered,
  });
}

async function Results({ query, locale }: { query: LibraryQuery; locale: string }) {
  const page = await searchSongs(query, { limit: PAGE_SIZE, offset: 0 });
  return <LibraryResults initial={page} locale={locale} query={query} />;
}

export default async function SongsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = parseLibraryQuery(await searchParams);
  const [t, all, facets, settings, albums] = await Promise.all([
    getTranslations("library"),
    getTranslations(),
    getLibraryFacets(),
    getSiteSettings(),
    searchAlbums(),
  ]);
  const breadcrumb = breadcrumbJsonLd([
    { name: all("song.home"), url: absoluteUrl(settings.siteUrl, localePath(locale, "/")) },
    { name: all("nav.songs"), url: absoluteUrl(settings.siteUrl, localePath(locale, "/songs")) },
  ]);

  return (
    <LibraryProvider query={query}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumb) }} />
      <div className="container-page flex flex-col gap-6 py-8 lg:py-12">
        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="type-h1">{t("title")}</h1>
          <p className="type-lead text-soft">{t("count", { count: facets.total })}</p>
        </header>

        <LibraryControls facets={facets} />

        {albums.length > 0 ? (
          <section aria-labelledby="library-albums" className="flex flex-col gap-4" data-testid="library-albums">
            <h2 id="library-albums" className="type-h2">
              {t("albumsTitle")}
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {albums.map((album) => (
                <AlbumCard key={album.slug} slug={album.slug} title={album.title} coverKey={album.coverKey} />
              ))}
            </div>
          </section>
        ) : null}

        <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
          <LibrarySidebar facets={facets} />
          <div id="library-results" className="min-w-0">
            <Suspense key={toQueryString(query)} fallback={<SongGridSkeleton />}>
              <Results query={query} locale={locale} />
            </Suspense>
          </div>
        </div>
      </div>
    </LibraryProvider>
  );
}
