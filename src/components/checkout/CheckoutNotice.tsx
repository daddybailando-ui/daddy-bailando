"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { usePathname, useRouter } from "@/i18n/navigation";

/**
 * Shown when the visitor returns from a cancelled or failed payment (FR-SHOP-17). The notice is
 * driven by `?checkout=cancelled|failed` on the song page; dismissing clears the query so a refresh
 * does not show it again.
 */
export function CheckoutNotice() {
  const t = useTranslations("checkout");
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const reason = params.get("checkout");
  const message = reason === "cancelled" ? t("cancelled") : reason === "failed" ? t("failedNotice") : null;

  if (!message) return null;

  return (
    <div
      role="status"
      data-testid="checkout-notice"
      className="flex flex-col gap-3 rounded-card border border-line bg-raised p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-ink">{message}</p>
      <Button type="button" variant="secondary" onClick={() => router.replace(pathname)}>
        {t("dismiss")}
      </Button>
    </div>
  );
}
