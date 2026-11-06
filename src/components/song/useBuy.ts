"use client";

import { useCheckout } from "@/components/checkout/CheckoutProvider";
import type { SongFormat, SongSummary } from "@/lib/types";

/** Buy button logic shared by the panel, the sticky bar and the featured card: opens the checkout dialog (FR-SHOP-01, FR-SONG-05). */
export function useBuy(song: SongSummary) {
  const { openCheckout } = useCheckout();
  return { buy: (format: SongFormat) => openCheckout(song, format) };
}
