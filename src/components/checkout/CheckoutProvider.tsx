"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useRequireAuth } from "@/components/auth/AuthProvider";
import type { ProviderName } from "@/lib/payments/types";
import type { SongFormat, SongSummary } from "@/lib/types";

// The dialog and its form load the first time someone presses Buy (NFR-03).
const CheckoutDialog = dynamic(() => import("./CheckoutDialog").then((module) => module.CheckoutDialog));

export type VatMode = { includesVat: boolean; ratePercent: number };

type CheckoutContextValue = {
  /** Opens the checkout dialog for a song (FR-SHOP-01): from a card, row, song page, the player or the home page. */
  openCheckout: (song: SongSummary, format?: SongFormat) => void;
};

const CheckoutContext = createContext<CheckoutContextValue | null>(null);

type Selection = { song: SongSummary; format: SongFormat | undefined };

export function CheckoutProvider({
  providers,
  vat,
  children,
}: {
  /** Payment providers that have keys, in the order they are offered. */
  providers: ReadonlyArray<ProviderName>;
  vat: VatMode;
  children: ReactNode;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const requireAuth = useRequireAuth();
  // When the site requires an account to buy, a signed-out visitor gets the sign-in dialog first.
  const openCheckout = useCallback(
    (song: SongSummary, format?: SongFormat) =>
      requireAuth({ type: "buy", song, ...(format ? { format } : {}) }, () => setSelection({ song, format })),
    [requireAuth],
  );
  const value = useMemo(() => ({ openCheckout }), [openCheckout]);

  return (
    <CheckoutContext.Provider value={value}>
      {children}
      {selection ? (
        <CheckoutDialog
          key={selection.song.id}
          song={selection.song}
          initialFormat={selection.format}
          providers={providers}
          vat={vat}
          onClose={() => setSelection(null)}
        />
      ) : null}
    </CheckoutContext.Provider>
  );
}

export function useCheckout(): CheckoutContextValue {
  const context = useContext(CheckoutContext);
  // Outside the provider (the component gallery) the buttons simply do nothing.
  return context ?? { openCheckout: () => undefined };
}
