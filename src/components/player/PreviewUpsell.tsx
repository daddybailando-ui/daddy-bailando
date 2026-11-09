"use client";

import { useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import type { SongSummary } from "@/lib/types";

/**
 * Shown when the server sent a preview. Signed-out visitors get the existing sign-in dialog.
 * Signed-in visitors go to the subscribe page. The audio decision stays on the server.
 */
export function PreviewUpsell({ song, visible }: { song: SongSummary; visible: boolean }) {
  const t = useTranslations("player");
  const auth = useAuth();
  if (!visible) return null;

  if (!auth.signedIn) {
    return (
      <Button
        variant="secondary"
        data-testid="preview-subscribe"
        onClick={() => auth.openSignIn({ type: "play", song })}
        className="max-w-full"
      >
        <span className="truncate">{t("subscribeFull")}</span>
      </Button>
    );
  }

  return (
    <span data-testid="preview-subscribe">
      <Button href="/subscribe" variant="secondary" className="max-w-full">
        <span className="truncate">{t("subscribeFull")}</span>
      </Button>
    </span>
  );
}
