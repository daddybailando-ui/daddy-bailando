import { locales } from "@/i18n/routing";
import { absoluteUrl, localePath } from "./seo";

/** Public pages that search engines may list (PRD section 15). Songs are added from the catalogue. */
export const PUBLIC_PATHS = [
  "/",
  "/songs",
  "/subscribe",
  "/for-singers-and-radio",
  "/for-singers-and-radio/register",
  "/about",
  "/contact",
  "/privacy",
  "/terms",
  "/imprint",
  "/cookies",
  "/licensing-terms",
] as const;

/** Legal pages (PRD section 7): server rendered, no ads. */
export const LEGAL_PAGES = ["privacy", "terms", "imprint", "cookies", "licensing-terms"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

export function isLegalPage(value: string): value is LegalPage {
  return (LEGAL_PAGES as readonly string[]).includes(value);
}

/** Alternate-language addresses of one page (FR-I18N-04), including `x-default`. */
export function languageAlternates(siteUrl: string, path: string): Record<string, string> {
  const entries = locales.map((locale) => [locale, absoluteUrl(siteUrl, localePath(locale, path))] as const);
  return { ...Object.fromEntries(entries), "x-default": absoluteUrl(siteUrl, localePath("en", path)) };
}

/** Canonical address and language alternates for a page's metadata (FR-I18N-04). */
export function pageAlternates(siteUrl: string, locale: string, path: string) {
  return {
    canonical: absoluteUrl(siteUrl, localePath(locale, path)),
    languages: languageAlternates(siteUrl, path),
  };
}
