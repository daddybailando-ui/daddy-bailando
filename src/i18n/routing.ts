import { defineRouting } from "next-intl/routing";

export const locales = ["en", "de", "es", "fr"] as const;
export type Locale = (typeof locales)[number];

// FR-I18N-01: English at /, German /de, Spanish /es, French /fr.
// FR-I18N-03: browser language is suggested, never forced (no automatic detection).
export const routing = defineRouting({
  locales,
  defaultLocale: "en",
  localePrefix: "as-needed",
  localeDetection: false,
});

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}
