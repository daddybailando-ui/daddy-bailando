"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics";

/**
 * Counts a finished purchase once per order and browser (PRD section 15). No order number or email
 * is sent; the guard keeps a page refresh from counting the same purchase again.
 */
export function PurchaseTracker({ orderKey }: { orderKey: string }) {
  useEffect(() => {
    const storageKey = `purchase-tracked:${orderKey}`;
    try {
      if (window.sessionStorage.getItem(storageKey)) return;
      window.sessionStorage.setItem(storageKey, "1");
    } catch {
      // Storage can be blocked; counting twice is better than never.
    }
    trackEvent("purchase_completed");
  }, [orderKey]);
  return null;
}
