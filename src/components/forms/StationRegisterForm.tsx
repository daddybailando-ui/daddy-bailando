"use client";

import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Checkbox, FormField, Input, Select, Textarea } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";
import { trackEvent } from "@/lib/analytics";
import { stationTypes } from "@/lib/validation/forms";

type Status = "idle" | "sending" | "sent" | "error";

/** Station registration form (FR-IND-08, FR-IND-09, FR-IND-16). */
export function StationRegisterForm() {
  const t = useTranslations("industry");
  const locale = useLocale();
  const id = useId();
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [type, setType] = useState<(typeof stationTypes)[number]>("internet");
  const [country, setCountry] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [websiteHp, setWebsiteHp] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>("idle");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "sending") return;
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = t("errors.required");
    if (!contactName.trim()) next.contactName = t("errors.required");
    if (!country.trim()) next.country = t("errors.required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t("errors.email");
    if (!consent) next.consent = t("errors.consent");
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setStatus("sending");
    try {
      const response = await fetch("/api/station-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          website,
          type,
          country,
          contactName,
          email,
          playlistUrl,
          message,
          consent: true,
          websiteHp,
          locale,
        }),
      });
      if (!response.ok) {
        setStatus(response.status === 422 ? "idle" : "error");
        if (response.status === 422) setErrors({ form: t("errors.invalid") });
        return;
      }
      trackEvent("station_registration_sent", {});
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="flex items-start gap-4 rounded-card border border-line bg-surface p-5" data-testid="station-sent">
        <SuccessCheck className="size-10 shrink-0" />
        <div>
          <p className="type-h3">{t("register.sentTitle")}</p>
          <p className="text-soft">{t("register.sentText")}</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="station-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("fields.stationName")} htmlFor={`${id}-name`} error={errors.name} required>
          <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} invalid={Boolean(errors.name)} />
        </FormField>
        <FormField label={t("fields.website")} htmlFor={`${id}-website`}>
          <Input id={`${id}-website`} type="url" value={website} onChange={(e) => setWebsite(e.target.value)} autoComplete="url" />
        </FormField>
        <FormField label={t("fields.stationType")} htmlFor={`${id}-type`}>
          <Select id={`${id}-type`} value={type} onChange={(e) => setType(e.target.value as (typeof stationTypes)[number])}>
            {stationTypes.map((value) => (
              <option key={value} value={value}>
                {t(`stationTypes.${value}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={t("fields.country")} htmlFor={`${id}-country`} error={errors.country} required>
          <Input id={`${id}-country`} value={country} onChange={(e) => setCountry(e.target.value)} invalid={Boolean(errors.country)} autoComplete="country-name" />
        </FormField>
        <FormField label={t("fields.contactName")} htmlFor={`${id}-contact`} error={errors.contactName} required>
          <Input id={`${id}-contact`} value={contactName} onChange={(e) => setContactName(e.target.value)} invalid={Boolean(errors.contactName)} autoComplete="name" />
        </FormField>
        <FormField label={t("fields.email")} htmlFor={`${id}-email`} error={errors.email} required>
          <Input id={`${id}-email`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={Boolean(errors.email)} autoComplete="email" />
        </FormField>
      </div>
      <FormField label={t("fields.playlistUrl")} htmlFor={`${id}-playlist`}>
        <Input id={`${id}-playlist`} type="url" value={playlistUrl} onChange={(e) => setPlaylistUrl(e.target.value)} />
      </FormField>
      <FormField label={t("fields.message")} htmlFor={`${id}-message`}>
        <Textarea id={`${id}-message`} value={message} onChange={(e) => setMessage(e.target.value)} rows={5} />
      </FormField>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          {t("fields.honeypot")}
          <input tabIndex={-1} autoComplete="off" value={websiteHp} onChange={(e) => setWebsiteHp(e.target.value)} />
        </label>
      </div>
      <div>
        <Checkbox id={`${id}-consent`} checked={consent} onCheckedChange={setConsent} invalid={Boolean(errors.consent)} label={t("fields.consent")} />
        {errors.consent ? (
          <p role="alert" className="type-small text-error">
            {errors.consent}
          </p>
        ) : null}
      </div>
      {status === "error" || errors.form ? (
        <p role="alert" className="type-small text-error">
          {errors.form ?? t("errors.failed")}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={status === "sending"} className="self-start">
        {t("register.submit")}
      </Button>
    </form>
  );
}
