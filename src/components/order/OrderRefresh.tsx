"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

const EVERY_MS = 3000;
const MAX_TRIES = 20;

/**
 * While the payment is still being confirmed the page asks again every few seconds (up to a minute),
 * so the buyer sees the downloads appear without pressing anything (FR-SHOP-08).
 */
export function OrderRefresh() {
  const router = useRouter();
  useEffect(() => {
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      router.refresh();
      if (tries >= MAX_TRIES) window.clearInterval(timer);
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}
