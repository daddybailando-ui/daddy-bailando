"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { useRouter } from "@/i18n/navigation";

type Step = "idle" | "confirm" | "deleting" | "error";

/** Account deletion needs two deliberate taps (FR-ACC-08). */
export function DeleteAccount() {
  const t = useTranslations("account");
  const router = useRouter();
  const [step, setStep] = useState<Step>("idle");

  async function remove() {
    setStep("deleting");
    try {
      const response = await fetch("/api/account/delete", { method: "POST" });
      if (!response.ok) {
        setStep("error");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setStep("error");
    }
  }

  if (step === "idle") {
    return (
      <Button variant="secondary" onClick={() => setStep("confirm")}>
        {t("deleteButton")}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3" role="group" aria-label={t("deleteTitle")}>
      <p className="font-medium">{t("deleteAsk")}</p>
      <div className="flex flex-wrap gap-3">
        <Button loading={step === "deleting"} onClick={remove}>
          {t("deleteConfirm")}
        </Button>
        <Button variant="ghost" disabled={step === "deleting"} onClick={() => setStep("idle")}>
          {t("deleteCancel")}
        </Button>
      </div>
      {step === "error" ? (
        <p role="alert" className="type-small text-error">
          {t("deleteFailed")}
        </p>
      ) : null}
    </div>
  );
}
