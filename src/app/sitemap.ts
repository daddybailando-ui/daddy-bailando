import type { MetadataRoute } from "next";
import { locales } from "@/i18n/routing";
import { listSitemapCollections } from "@/lib/data/collections";
import { listSitemapSongs } from "@/lib/data/sitemap";
import { absoluteUrl, localePath } from "@/lib/seo";
import { getSiteSettings } from "@/lib/settings";
import { PUBLIC_PATHS, languageAlternates } from "@/lib/site-paths";

export const revalidate = 3600;

/** One sitemap with an entry per page and per language, each pointing at its alternates (FR-I18N-04). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [settings, songList, collectionList] = await Promise.all([
    getSiteSettings(),
    listSitemapSongs(),
    listSitemapCollections(),
  ]);
  const now = new Date();

  const pages = [
    ...PUBLIC_PATHS.map((path) => ({ path, lastModified: now })),
    ...songList.map((song) => ({ path: `/songs/${song.slug}`, lastModified: song.updatedAt })),
    ...collectionList.map((collection) => ({ path: `/collections/${collection.slug}`, lastModified: collection.updatedAt })),
  ];

  return pages.flatMap(({ path, lastModified }) =>
    locales.map((locale) => ({
      url: absoluteUrl(settings.siteUrl, localePath(locale, path)),
      lastModified,
      alternates: { languages: languageAlternates(settings.siteUrl, path) },
    })),
  );
}
