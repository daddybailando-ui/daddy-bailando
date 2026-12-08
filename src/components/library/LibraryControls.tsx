"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { Chip } from "@/components/ui/Chip";
import { Input, Select } from "@/components/ui/Field";
import { BottomSheet } from "@/components/ui/Overlay";
import { Segmented } from "@/components/ui/Segmented";
import {
  EMPTY_QUERY,
  activeFilterCount,
  defaultSort,
  type LibraryFacets,
  type LibraryQuery,
  type LibrarySort,
} from "@/lib/library/params";
import { viewStore, type LibraryView } from "@/lib/library/view-store";
import { languageName } from "@/lib/language";
import { FilterGroups } from "./FilterGroups";
import { useLibrary } from "./LibraryProvider";

const SEARCH_DELAY_MS = 250;

/** Typing a search word switches to best match; clearing it switches back (unless the sort was chosen). */
export function withSearch(query: LibraryQuery, q: string): LibraryQuery {
  const wasDefault = query.sort === defaultSort(query.q);
  let sort: LibrarySort = query.sort;
  if (wasDefault) sort = defaultSort(q);
  else if (sort === "relevance" && !q) sort = "newest";
  return { ...query, q, sort };
}

export function useLibraryView(): [LibraryView, (view: LibraryView) => void] {
  const view = useSyncExternalStore(viewStore.subscribe, viewStore.getSnapshot, viewStore.getServerSnapshot);
  return [view, viewStore.set];
}

export function LibraryControls({ facets }: { facets: LibraryFacets }) {
  const t = useTranslations("library");
  const common = useTranslations("common");
  const locale = useLocale();
  const { query, apply } = useLibrary();
  const [view, setView] = useLibraryView();
  const [sheetOpen, setSheetOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | null>(null);

  // Back and forward change the address; keep the box in step unless the visitor is typing in it.
  useEffect(() => {
    const input = inputRef.current;
    if (input && document.activeElement !== input && input.value !== query.q) input.value = query.q;
  }, [query.q]);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  function submitSearch(value: string) {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const q = value.replace(/\s+/g, " ").trim();
    if (q === query.q) return;
    apply(withSearch(query, q));
  }

  // The search box follows the address through the effect above, so these need not touch it.
  function clearAll() {
    apply({ ...EMPTY_QUERY, sort: query.sort === "relevance" ? "newest" : query.sort });
  }

  function removeSearchWord() {
    apply(withSearch(query, ""));
  }

  const filterCount = activeFilterCount(query);
  const sortOptions: Array<{ value: LibrarySort; label: string }> = [
    ...(query.q ? [{ value: "relevance" as const, label: t("sortRelevance") }] : []),
    { value: "newest", label: t("sortNewest") },
    { value: "oldest", label: t("sortOldest") },
    { value: "title", label: t("sortTitle") },
    { value: "popular", label: t("sortPopular") },
  ];

  const chips: Array<{ key: string; label: string; remove: () => void }> = [
    ...(query.q
      ? [
          {
            key: "q",
            label: `“${query.q}”`,
            remove: removeSearchWord,
          },
        ]
      : []),
    ...query.style.map((value) => ({
      key: `style-${value}`,
      label: value,
      remove: () => apply({ ...query, style: query.style.filter((item) => item !== value) }),
    })),
    ...query.mood.map((value) => ({
      key: `mood-${value}`,
      label: value,
      remove: () => apply({ ...query, mood: query.mood.filter((item) => item !== value) }),
    })),
    ...query.language.map((value) => ({
      key: `language-${value}`,
      label: languageName(value, locale),
      remove: () => apply({ ...query, language: query.language.filter((item) => item !== value) }),
    })),
    ...query.year.map((value) => ({
      key: `year-${value}`,
      label: String(value),
      remove: () => apply({ ...query, year: query.year.filter((item) => item !== value) }),
    })),
    ...query.available.map((value) => ({
      key: `available-${value}`,
      label:
        value === "stream" ? t("availableStream") : value === "download" ? t("availableDownload") : t("availableCd"),
      remove: () => apply({ ...query, available: query.available.filter((item) => item !== value) }),
    })),
    ...(query.collection
      ? [
          {
            key: "collection",
            label: facets.collections.find((item) => item.slug === query.collection)?.title ?? query.collection,
            remove: () => apply({ ...query, collection: null }),
          },
        ]
      : []),
    ...(query.allVersions
      ? [{ key: "versions", label: t("allVersions"), remove: () => apply({ ...query, allVersions: false }) }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-center">
        <form
          role="search"
          aria-label={t("searchLabel")}
          className="relative"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch(inputRef.current?.value ?? "");
          }}
        >
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-soft"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            autoComplete="off"
            enterKeyHint="search"
            maxLength={100}
            className="pl-11 pr-12"
            onChange={(event) => {
              const value = event.target.value;
              if (timer.current !== null) window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => submitSearch(value), SEARCH_DELAY_MS);
            }}
          />
          {query.q ? (
            <Tooltip label={t("clearSearch")} className="absolute right-1.5 top-1/2 -translate-y-1/2">
              <button
                type="button"
                aria-label={t("clearSearch")}
                onClick={() => {
                  if (inputRef.current) {
                    inputRef.current.value = "";
                    inputRef.current.focus();
                  }
                  submitSearch("");
                }}
                className="flex size-10 items-center justify-center rounded-pill text-soft transition-colors duration-150 hover:bg-surface hover:text-ink active:bg-line"
              >
                <X className="size-5" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </Tooltip>
          ) : null}
        </form>

        <Select
          value={query.sort}
          onChange={(event) => apply({ ...query, sort: event.target.value as LibrarySort })}
          className="md:w-52"
          aria-label={t("sort")}
        >
          {sortOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>

        <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
          <Button
            variant="secondary"
            className="lg:hidden"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
          >
            <SlidersHorizontal className="size-5" strokeWidth={1.5} aria-hidden="true" />
            {filterCount > 0 ? t("filtersWithCount", { count: filterCount }) : t("filters")}
          </Button>
          <Segmented<LibraryView>
            label={t("view")}
            value={view}
            onChange={setView}
            options={[
              { value: "grid", label: t("viewGrid") },
              { value: "list", label: t("viewList") },
            ]}
          />
        </div>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2" aria-label={t("activeFilters")} role="group">
          {chips.map((chip) => (
            <Chip
              key={chip.key}
              selected
              onRemove={chip.remove}
              removeLabel={t("removeFilter", { name: chip.label })}
            >
              {chip.label}
            </Chip>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="min-h-10 rounded-input px-2 text-sm text-soft underline underline-offset-4 transition-colors duration-150 hover:text-ink active:text-accent"
          >
            {t("clearAll")}
          </button>
        </div>
      ) : null}

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={t("filtersTitle")}
        closeLabel={common("close")}
      >
        <FilterGroups facets={facets} />
        <div className="sticky bottom-0 -mx-6 mt-6 flex gap-3 border-t border-line bg-surface px-6 pt-4">
          <Button variant="secondary" className="flex-1" onClick={clearAll} disabled={filterCount === 0 && !query.q}>
            {t("clearAll")}
          </Button>
          <Button className="flex-1" onClick={() => setSheetOpen(false)}>
            {t("showResults")}
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}
