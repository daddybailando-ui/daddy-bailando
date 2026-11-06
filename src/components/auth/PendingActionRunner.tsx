"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { usePlaylistPicker } from "@/components/playlist/PlaylistProvider";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "./AuthProvider";

/**
 * Finishes what a visitor tried before signing in: the playlist sheet opens for the song, the
 * checkout opens for the song and format, and a short toast says what happened. Placed inside the
 * playlist and checkout providers so it can reach them. Renders nothing.
 */
export function PendingActionRunner() {
  const t = useTranslations("auth");
  const toast = useToast();
  const { signedIn, pending, claimPending } = useAuth();
  const { openPlaylistPicker } = usePlaylistPicker();
  const { openCheckout } = useCheckout();

  useEffect(() => {
    if (!signedIn || !pending) return;
    const action = claimPending();
    if (!action) return;
    toast.show(t(`resumed.${action.type}`, { song: action.song.title }), "success");
    if (action.type === "playlist") openPlaylistPicker(action.song);
    // A browser only starts sound after a click, so "play" ends with the toast; the visitor presses play.
    if (action.type === "buy") openCheckout(action.song, action.format);
  }, [signedIn, pending, claimPending, toast, t, openPlaylistPicker, openCheckout]);

  return null;
}
