"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics";

/** Counts a song page view as an analytics event (PRD section 15). Renders nothing. */
export function SongViewTracker({ catalogueId }: { catalogueId: string }) {
  useEffect(() => {
    trackEvent("song_viewed", { song: catalogueId });
  }, [catalogueId]);
  return null;
}
