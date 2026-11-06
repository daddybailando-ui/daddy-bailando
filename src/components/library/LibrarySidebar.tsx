"use client";

import { useTranslations } from "next-intl";
import type { LibraryFacets } from "@/lib/library/params";
import { FilterGroups } from "./FilterGroups";

/** Filters beside the list on desktop (FR-LIB-03). On phones they open in a bottom sheet (FR-LIB-07). */
export function LibrarySidebar({ facets }: { facets: LibraryFacets }) {
  const t = useTranslations("library");
  return (
    <aside aria-label={t("filtersTitle")} className="hidden lg:block">
      <div className="sticky top-[calc(var(--header-h)+24px)] max-h-[calc(100dvh-var(--header-h)-var(--player-space)-48px)] overflow-y-auto pr-2">
        <FilterGroups facets={facets} />
      </div>
    </aside>
  );
}
