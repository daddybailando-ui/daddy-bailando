"use client";

import { useEffect } from "react";

function isPhone(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 767px)").matches;
}

function isReload(): boolean {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === "reload";
}

function toTop(): void {
  if (!isPhone() || !isReload()) return;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);
}

/**
 * On phones, a refresh starts the current page from the top (NFR-02, decision 78). Desktop and
 * back/forward keep the browser's usual scroll restoration.
 */
export function MobileScrollReset() {
  useEffect(() => {
    toTop();
    window.addEventListener("pageshow", toTop);
    return () => window.removeEventListener("pageshow", toTop);
  }, []);
  return null;
}
