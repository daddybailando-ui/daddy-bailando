"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { SearchResults } from "@/components/search/SearchResults";
import { useSongSearch } from "@/components/search/useSongSearch";
import { Dialog } from "@/components/ui/Overlay";
import { Input } from "@/components/ui/Field";
import { useRouter } from "@/i18n/navigation";
import { useShell } from "./ShellContext";

/** The search dialog itself (FR-LIB-13). Loaded the first time search is opened (NFR-03). */
export default function SearchDialog() {
  const t = useTranslations();
  const router = useRouter();
  const { searchOpen, setSearchOpen } = useShell();
  const [query, setQuery] = useState("");
  const state = useSongSearch(query);

  function close() {
    setSearchOpen(false);
  }

  return (
    <Dialog
      open={searchOpen}
      onOpenChange={setSearchOpen}
      title={t("common.search")}
      hideTitle
      closeLabel={t("common.close")}
    >
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (!state.trimmed) return;
          close();
          router.push(`/songs?q=${encodeURIComponent(state.trimmed)}`);
        }}
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-soft"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t("common.search")}
            placeholder={t("library.searchPlaceholder")}
            autoComplete="off"
            enterKeyHint="search"
            maxLength={100}
            className="pl-11"
            autoFocus
          />
        </div>
      </form>

      <div className="mt-4 min-h-12">
        <SearchResults state={state} onNavigate={close} />
      </div>
    </Dialog>
  );
}
