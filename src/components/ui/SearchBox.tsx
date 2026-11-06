import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { localePath } from "@/lib/seo";
import { Button } from "./Button";

/**
 * Search form that works without scripts: it opens the library with the words as the `q` address
 * parameter. Used on the not-available page and the 404 page (FR-SONG-14, PRD section 8).
 */
export function SearchBox({ className }: { className?: string }) {
  const t = useTranslations("common");
  const locale = useLocale();
  return (
    <form action={localePath(locale, "/songs")} method="get" role="search" className={className}>
      <label htmlFor="not-found-search" className="sr-only">
        {t("search")}
      </label>
      <div className="flex gap-2">
        <input
          id="not-found-search"
          type="search"
          name="q"
          autoComplete="off"
          maxLength={100}
          placeholder={t("searchSongs")}
          className="min-h-12 w-full min-w-0 rounded-input border border-line bg-raised px-3.5 text-base text-ink placeholder:text-faint transition-colors duration-150 hover:border-soft focus-visible:border-focus"
        />
        <Button type="submit" size="lg">
          <Search className="size-5" strokeWidth={1.5} aria-hidden="true" />
          {t("search")}
        </Button>
      </div>
    </form>
  );
}
