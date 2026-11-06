"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { SearchResults } from "@/components/search/SearchResults";
import { useSongSearch } from "@/components/search/useSongSearch";
import { Input } from "@/components/ui/Field";
import { useRouter } from "@/i18n/navigation";
import { trackEvent } from "@/lib/analytics";

/**
 * Home search (FR-HOME-04): after two characters a result list opens under the field (title, style,
 * lyrics); Enter opens the library with the query.
 */
export function HeroSearch() {
  const t = useTranslations("home");
  const router = useRouter();
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const state = useSongSearch(query);
  const showPanel = open && state.ready;

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (container.current && !container.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  return (
    <div ref={container} className="relative w-full">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (!state.trimmed) return;
          trackEvent("search_used", { source: "home" });
          setOpen(false);
          router.push(`/songs?q=${encodeURIComponent(state.trimmed)}`);
        }}
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-soft"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false);
            }}
            aria-label={t("searchLabel")}
            aria-controls={showPanel ? panelId : undefined}
            aria-expanded={showPanel}
            placeholder={t("searchPlaceholder")}
            autoComplete="off"
            enterKeyHint="search"
            maxLength={100}
            className="min-h-14 rounded-input pl-12 pr-5 text-base"
          />
        </div>
      </form>

      {showPanel ? (
        <div
          id={panelId}
          className="absolute inset-x-0 top-full z-30 mt-2 max-h-[60dvh] overflow-y-auto rounded-card border border-line bg-surface p-2 anim-fade"
        >
          <SearchResults state={state} onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}
