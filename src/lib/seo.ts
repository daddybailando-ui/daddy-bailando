import { coverShareUrl } from "./media";
import type { SongDetail } from "./types";

export const ARTIST_NAME = "Daddy Bailando";

/** ISO 8601 duration for structured data, for example 200 seconds is PT3M20S. */
export function isoDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `PT${minutes}M${seconds}S`;
}

/** Page address for a locale: English has no prefix (FR-I18N-01). */
export function localePath(locale: string, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  const prefix = locale === "en" ? "" : `/${locale}`;
  return clean === "/" ? prefix || "/" : `${prefix}${clean}`;
}

export function absoluteUrl(siteUrl: string, path: string): string {
  return `${siteUrl.replace(/\/$/, "")}${path}`;
}

/**
 * The share image of a song (FR-SONG-12): the 1200 by 630 card made by the audio worker, or, for a
 * song with no cover yet, a generated card from `/api/og/[slug]`.
 */
export function shareImageUrl(siteUrl: string, song: Pick<SongDetail, "slug" | "coverKey">): string {
  if (song.coverKey) return coverShareUrl(song.coverKey);
  return absoluteUrl(siteUrl, `/api/og/${encodeURIComponent(song.slug)}`);
}

/** JSON-LD for a music recording (FR-SONG-13): name, artist, length, cover, date and ISRC if present. */
export function songJsonLd(song: SongDetail, options: { url: string; image: string }): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    name: song.title,
    url: options.url,
    byArtist: { "@type": "MusicGroup", name: ARTIST_NAME },
    duration: isoDuration(song.lengthSeconds),
    image: options.image,
    ...(song.releaseAt ? { datePublished: song.releaseAt.slice(0, 10) } : {}),
    ...(song.isrc ? { isrcCode: song.isrc } : {}),
    ...(song.style ? { genre: song.style } : {}),
    inLanguage: song.language,
  };
}

/** JSON-LD for the organisation on the home page (PRD section 15). `sameAs` lists real profile links. */
export function organizationJsonLd(options: {
  url: string;
  logo: string;
  sameAs: string[];
  email: string | null;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: ARTIST_NAME,
    url: options.url,
    logo: options.logo,
    sameAs: options.sameAs,
    ...(options.email ? { email: options.email } : {}),
  };
}

/** JSON-LD breadcrumb trail for song and library pages (PRD section 15). */
export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; url: string }>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/** Safe to place inside a script tag: the less-than sign cannot close it. */
export function jsonLdString(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
