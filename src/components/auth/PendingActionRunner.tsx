"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { usePlaylistPicker } from "@/components/playlist/PlaylistProvider";
import { useToast } from "@/components/ui/Toast";
import { useRouter } from "@/i18n/navigation";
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
  const { openCheckout, openCheckoutMany, openAlbumCheckout } = useCheckout();
  const router = useRouter();

  useEffect(() => {
    if (!signedIn || !pending) return;
    const action = claimPending();
    if (!action) return;
    toast.show(
      action.type === "buy-many"
        ? t("resumed.buy-many", { count: action.items.length })
        : action.type === "buy-album"
          ? t("resumed.buy-album", { album: action.albumTitle })
          : t(`resumed.${action.type}`, { song: action.song.title }),
      "success",
    );
    if (action.type === "playlist") openPlaylistPicker(action.song);
    if (action.type === "buy") openCheckout(action.song, action.format);
    if (action.type === "buy-many") openCheckoutMany(action.items, action.source);
    if (action.type === "buy-album") openAlbumCheckout(action.albumSlug, action.albumTitle);
    // Signing in does not unlock the song. Continue to the subscribe page.
    if (action.type === "play") router.push("/subscribe");
  }, [signedIn, pending, claimPending, toast, t, openPlaylistPicker, openCheckout, openCheckoutMany, openAlbumCheckout, router]);

  return null;
}
