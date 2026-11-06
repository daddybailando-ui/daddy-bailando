"use client";

import { useTranslations } from "next-intl";
import { BrandBadge } from "@/components/ui/BrandBadge";
import { Button } from "@/components/ui/Button";

/** 500: friendly message with a retry, no technical text. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations();
  return (
    <div className="container-page section flex flex-col items-start gap-6">
      <BrandBadge alt={t("errors.logoAlt")} />
      <h1 className="type-h1">{t("errors.serverTitle")}</h1>
      <p className="type-lead measure text-soft">{t("errors.serverText")}</p>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={reset}>
          {t("common.tryAgain")}
        </Button>
        <Button href="/" variant="secondary" size="lg">
          {t("errors.goHome")}
        </Button>
      </div>
    </div>
  );
}
