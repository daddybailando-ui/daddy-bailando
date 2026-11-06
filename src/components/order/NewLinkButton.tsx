"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useRouter } from "@/i18n/navigation";

/** "Get a new link" (FR-SHOP-10): fresh links by email, and the page shows them straight away. */
export function NewLinkButton({ token }: { token: string }) {
  const t = useTranslations("order");
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function request() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/orders/${token}/new-link`, { method: "POST" });
      if (response.status === 429) {
        toast.show(t("newLinkLimited"), "error");
      } else if (!response.ok) {
        toast.show(t("newLinkFailed"), "error");
      } else {
        const body = (await response.json()) as { sent?: boolean };
        toast.show(body.sent ? t("newLinkSent") : t("newLinkNotSent"), body.sent ? "success" : "error");
        router.refresh();
      }
    } catch {
      toast.show(t("newLinkFailed"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="secondary" size="lg" loading={busy} onClick={() => void request()}>
      {t("newLink")}
    </Button>
  );
}
