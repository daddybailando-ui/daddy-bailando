import type { Metadata } from "next";
import { ARTIST_NAME, absoluteUrl } from "./seo";
import { getSiteSettings } from "./settings";
import { pageAlternates } from "./site-paths";

/** The share image used by pages that are not songs: the generated card with the artist name. */
export const DEFAULT_SHARE_IMAGE_PATH = "/api/og/daddy-bailando";

/**
 * Unique title, description, canonical address, language tags and large share card for a page
 * (PRD section 15, FR-I18N-04).
 */
export async function pageMetadata(options: {
  locale: string;
  path: string;
  title?: string;
  description: string;
  index?: boolean;
}): Promise<Metadata> {
  const settings = await getSiteSettings();
  const alternates = pageAlternates(settings.siteUrl, options.locale, options.path);
  const image = absoluteUrl(settings.siteUrl, DEFAULT_SHARE_IMAGE_PATH);
  return {
    ...(options.title ? { title: options.title } : {}),
    description: options.description,
    alternates,
    openGraph: {
      type: "website",
      url: alternates.canonical,
      ...(options.title ? { title: options.title } : {}),
      description: options.description,
      siteName: ARTIST_NAME,
      locale: options.locale,
      images: [{ url: image, width: 1200, height: 630, alt: ARTIST_NAME }],
    },
    twitter: { card: "summary_large_image", description: options.description, images: [image] },
    ...(options.index === false ? { robots: { index: false, follow: true } } : {}),
  };
}
