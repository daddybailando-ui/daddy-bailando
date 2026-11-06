"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useOptimistic,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "@/i18n/navigation";
import { trackEvent } from "@/lib/analytics";
import { toQueryString, type LibraryQuery } from "@/lib/library/params";

type LibraryState = {
  query: LibraryQuery;
  /** True while the new result is loading after a change. */
  pending: boolean;
  /** Writes the new state into the address; the server then renders the result (FR-LIB-08). */
  apply: (next: LibraryQuery) => void;
};

const LibraryContext = createContext<LibraryState | null>(null);

export function LibraryProvider({ query, children }: { query: LibraryQuery; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Chips and the sort box change at once; the list follows when the server answers.
  const [shown, setShown] = useOptimistic(query);

  const apply = useCallback(
    (next: LibraryQuery) => {
      const text = toQueryString(next);
      // A typed search is "search used"; chips, sort and the sidebar are "filter used" (PRD section 15).
      trackEvent(next.q === query.q ? "filter_used" : "search_used", { source: "library" });
      startTransition(() => {
        setShown(next);
        router.replace(text ? `/songs?${text}` : "/songs", { scroll: false });
      });
    },
    [query.q, router, setShown],
  );

  const value = useMemo(() => ({ query: shown, pending, apply }), [shown, pending, apply]);
  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryState {
  const context = useContext(LibraryContext);
  if (!context) throw new Error("useLibrary must be used inside LibraryProvider");
  return context;
}
