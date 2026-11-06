import { getRequestConfig } from "next-intl/server";
import { isLocale, routing } from "./routing";

type Messages = { [key: string]: string | Messages };

function isRecord(value: unknown): value is Messages {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// FR-I18N-02: missing keys fall back to English.
function mergeWithFallback(base: Messages, override: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = out[key];
    if (isRecord(value) && isRecord(current)) {
      out[key] = mergeWithFallback(current, value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = requested && isLocale(requested) ? requested : routing.defaultLocale;
  const english = (await import("../../messages/en.json")).default as Messages;
  if (locale === "en") {
    return { locale, messages: english };
  }
  const localized = (await import(`../../messages/${locale}.json`)).default as Messages;
  return { locale, messages: mergeWithFallback(english, localized) };
});
