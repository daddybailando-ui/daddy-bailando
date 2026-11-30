"use client";

import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useRequireAuth } from "@/components/auth/AuthProvider";
import type { ProviderName } from "@/lib/payments/types";
import type { SongFormat, SongSummary } from "@/lib/types";

// The dialog and its form load the first time someone presses Buy (NFR-03).
const CheckoutDialog = dynamic(() => import("./CheckoutDialog").then((module) => module.CheckoutDialog));
const CartCheckoutDialog = dynamic(() => import("./CartCheckoutDialog").then((module) => module.CartCheckoutDialog));
const AlbumCheckoutDialog = dynamic(() => import("./AlbumCheckoutDialog").then((module) => module.AlbumCheckoutDialog));

export type VatMode = { includesVat: boolean; ratePercent: number };
export type CheckoutItem = { song: SongSummary; format: SongFormat };

type CheckoutContextValue = {
  /** Opens the checkout dialog for a song (FR-SHOP-01): from a card, row, song page, the player or the home page. */
  openCheckout: (song: SongSummary, format?: SongFormat) => void;
  addToCart: (song: SongSummary, format: SongFormat) => void;
  openCart: () => void;
  openCheckoutMany: (items: ReadonlyArray<CheckoutItem>, source?: "selection" | "cart") => void;
  openAlbumCheckout: (albumSlug: string, albumTitle: string) => void;
  cartCount: number;
};

const CheckoutContext = createContext<CheckoutContextValue | null>(null);

type Selection =
  | { kind: "single"; song: SongSummary; format: SongFormat | undefined }
  | { kind: "many"; items: ReadonlyArray<CheckoutItem>; source: "cart" | "selection" }
  | { kind: "album"; albumSlug: string; albumTitle: string };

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
  const [cart, setCart] = useState<CheckoutItem[]>([]);
  const requireAuth = useRequireAuth();
  // When the site requires an account to buy, a signed-out visitor gets the sign-in dialog first.
  const openCheckout = useCallback(
    (song: SongSummary, format?: SongFormat) => {
      requireAuth(
        { type: "buy", song, ...(format ? { format } : {}) },
        () => setSelection({ kind: "single", song, format }),
      );
    },
    [requireAuth],
  );
  const addToCart = useCallback((song: SongSummary, format: SongFormat) => {
    setCart((current) => {
      const index = current.findIndex((item) => item.song.id === song.id);
      if (index < 0) return [...current, { song, format }];
      return current.map((item, itemIndex) => (itemIndex === index ? { song, format } : item));
    });
  }, []);
  const openCheckoutMany = useCallback(
    (items: ReadonlyArray<CheckoutItem>, source: "selection" | "cart" = "selection") => {
      if (items.length === 0 || items.length > 50) return;
      const selectionItems = [...items];
      requireAuth(
        { type: "buy-many", items: selectionItems, ...(source === "cart" ? { source } : {}) },
        () => setSelection({ kind: "many", items: selectionItems, source }),
      );
    },
    [requireAuth],
  );
  const openAlbumCheckout = useCallback(
    (albumSlug: string, albumTitle: string) => {
      requireAuth(
        { type: "buy-album", albumSlug, albumTitle },
        () => setSelection({ kind: "album", albumSlug, albumTitle }),
      );
    },
    [requireAuth],
  );
  const openCart = useCallback(() => {
    if (cart.length === 0) return;
    const items = [...cart];
    requireAuth(
      { type: "buy-many", items, source: "cart" },
      () => setSelection({ kind: "many", items, source: "cart" }),
    );
  }, [cart, requireAuth]);
  const updateSelectionItems = useCallback((items: ReadonlyArray<CheckoutItem>, source: "cart" | "selection") => {
    if (items.length === 0) {
      setSelection(null);
      if (source === "cart") setCart([]);
      return;
    }
    if (source === "cart") setCart([...items]);
    setSelection((current) =>
      current?.kind === "many" && current.source === source ? { ...current, items: [...items] } : current,
    );
  }, []);
  const closeSelection = useCallback(() => setSelection(null), []);
  const clearCart = useCallback(() => setCart([]), []);
  const value = useMemo(
    () => ({ openCheckout, addToCart, openCart, openCheckoutMany, openAlbumCheckout, cartCount: cart.length }),
    [addToCart, cart.length, openAlbumCheckout, openCart, openCheckout, openCheckoutMany],
  );

  return (
    <CheckoutContext.Provider value={value}>
      {children}
      {selection?.kind === "single" ? (
        <CheckoutDialog
          key={`single-${selection.song.id}`}
          song={selection.song}
          initialFormat={selection.format}
          providers={providers}
          vat={vat}
          onClose={closeSelection}
        />
      ) : null}
      {selection?.kind === "many" ? (
        <CartCheckoutDialog
          key={`${selection.source}-${selection.items.map((item) => item.song.id).join("-")}`}
          items={selection.items}
          providers={providers}
          vat={vat}
          source={selection.source}
          onItemsChange={updateSelectionItems}
          onClearCart={clearCart}
          onClose={closeSelection}
        />
      ) : null}
      {selection?.kind === "album" ? (
        <AlbumCheckoutDialog
          key={`album-${selection.albumSlug}`}
          albumSlug={selection.albumSlug}
          albumTitle={selection.albumTitle}
          providers={providers}
          onClose={closeSelection}
        />
      ) : null}
    </CheckoutContext.Provider>
  );
}

export function useCheckout(): CheckoutContextValue {
  const context = useContext(CheckoutContext);
  // Outside the provider (the component gallery) the buttons simply do nothing.
  return (
    context ?? {
      openCheckout: () => undefined,
      addToCart: () => undefined,
      openCart: () => undefined,
      openCheckoutMany: () => undefined,
      openAlbumCheckout: () => undefined,
      cartCount: 0,
    }
  );
}
