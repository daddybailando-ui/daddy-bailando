"use client";

import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Checkbox, FormField, Input } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";
import { trackEvent } from "@/lib/analytics";

type Purpose = "plans" | "release" | "newsletter";
type Status = "idle" | "sending" | "sent" | "error";

/**
 * Notify-me form with consent (PRD section 8). Errors show beside the field and the success state
 * is clear (FR-IND-16). The hidden field is a spam check that real visitors never fill in.
 */
export function NotifyForm({ purpose, source }: { purpose: Purpose; source: string }) {
  const t = useTranslations("notify");
  const locale = useLocale();
  const id = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<{ email?: string; consent?: string }>({});
  const [status, setStatus] = useState<Status>("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;

    const next: { email?: string; consent?: string } = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t("emailError");
    if (!consent) next.consent = t("consentError");
    setErrors(next);
    if (next.email || next.consent) return;

    setStatus("sending");
    try {
      const response = await fetch("/api/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose, locale, consent: true, website }),
      });
      if (response.status === 422) {
        setErrors({ email: t("emailError") });
        setStatus("idle");
        return;
      }
      if (!response.ok) {
        setStatus("error");
        return;
      }
      trackEvent("notify_me_sent", { purpose, source });
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="flex items-start gap-4 rounded-card border border-line bg-surface p-5" data-testid="notify-sent">
        <SuccessCheck className="size-10 shrink-0" />
        <div>
          <p className="type-h3">{t("sentTitle")}</p>
          <p className="text-soft">{t("sentText")}</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3" aria-label={t(`label.${purpose}`)}>
      <FormField label={t("email")} htmlFor={`${id}-email`} error={errors.email} required>
        <Input
          id={`${id}-email`}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? `${id}-email-error` : undefined}
          required
        />
      </FormField>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          {t("honeypot")}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </label>
      </div>
      <div>
        <Checkbox
          id={`${id}-consent`}
          checked={consent}
          onCheckedChange={setConsent}
          invalid={Boolean(errors.consent)}
          label={t(`consent.${purpose}`)}
        />
        {errors.consent ? (
          <p role="alert" className="type-small text-error">
            {errors.consent}
          </p>
        ) : null}
      </div>
      {status === "error" ? (
        <p role="alert" className="type-small text-error">
          {t("failed")}
        </p>
      ) : null}
      <div>
        <Button type="submit" size="lg" loading={status === "sending"}>
          {status === "sending" ? t("sending") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
