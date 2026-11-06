import type { MetadataRoute } from "next";
import { locales } from "@/i18n/routing";
import { absoluteUrl } from "@/lib/seo";
import { getSiteSettings } from "@/lib/settings";

/** Private pages stay out of search (PRD section 15): orders, downloads, admin, APIs, the component page. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSiteSettings();
  // A private test link (NOINDEX=true) asks every crawler to stay away.
  if (process.env.NOINDEX === "true") return { rules: { userAgent: "*", disallow: "/" } };
  const localised = (path: string) => locales.map((locale) => (locale === "en" ? path : `/${locale}${path}`));
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api/",
          "/auth/",
          "/download/",
          "/s/",
          ...localised("/orders/"),
          ...localised("/notify/"),
          ...localised("/dev/"),
        ],
      },
    ],
    sitemap: absoluteUrl(settings.siteUrl, "/sitemap.xml"),
  };
}
