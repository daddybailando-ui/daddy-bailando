"use client";

import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Checkbox, FormField, Input, Select, Textarea } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";
import { contactTopics } from "@/lib/validation/forms";

type Status = "idle" | "sending" | "sent" | "error";

/** Contact form (FR-CONT-03 to 05, FR-CONT-08, FR-CONT-09). */
export function ContactForm({ initialTopic, askOrderNumber }: { initialTopic?: string; askOrderNumber?: boolean }) {
  const t = useTranslations("contact");
  const locale = useLocale();
  const id = useId();
  const topicDefault = contactTopics.find((value) => value === initialTopic) ?? "general";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<(typeof contactTopics)[number]>(topicDefault);
  const [message, setMessage] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>("idle");
  const showOrder = askOrderNumber || topic === "download";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "sending") return;
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = t("errors.required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t("errors.email");
    if (!message.trim()) next.message = t("errors.required");
    if (!consent) next.consent = t("errors.consent");
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, topic, message, orderNumber, consent: true, website, locale }),
      });
      if (!response.ok) {
        // Keep the message if sending fails (FR-CONT-09).
        setStatus("error");
        return;
      }
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="flex items-start gap-4 rounded-card border border-line bg-surface p-5" data-testid="contact-sent">
        <SuccessCheck className="size-10 shrink-0" />
        <div>
          <p className="type-h3">{t("sentTitle")}</p>
          <p className="text-soft">{t("sentText")}</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="contact-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("fields.name")} htmlFor={`${id}-name`} error={errors.name} required>
          <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} invalid={Boolean(errors.name)} autoComplete="name" />
        </FormField>
        <FormField label={t("fields.email")} htmlFor={`${id}-email`} error={errors.email} required>
          <Input id={`${id}-email`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={Boolean(errors.email)} autoComplete="email" />
        </FormField>
      </div>
      <FormField label={t("fields.topic")} htmlFor={`${id}-topic`}>
        <Select id={`${id}-topic`} value={topic} onChange={(e) => setTopic(e.target.value as (typeof contactTopics)[number])}>
          {contactTopics.map((value) => (
            <option key={value} value={value}>
              {t(`topics.${value}`)}
            </option>
          ))}
        </Select>
      </FormField>
      {showOrder ? (
        <FormField label={t("fields.orderNumber")} htmlFor={`${id}-order`} hint={t("fields.orderHint")}>
          <Input id={`${id}-order`} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
        </FormField>
      ) : null}
      <FormField label={t("fields.message")} htmlFor={`${id}-message`} error={errors.message} required>
        <Textarea id={`${id}-message`} value={message} onChange={(e) => setMessage(e.target.value)} invalid={Boolean(errors.message)} rows={6} />
      </FormField>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          {t("fields.honeypot")}
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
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
      {status === "error" ? (
        <p role="alert" className="type-small text-error">
          {t("errors.failed")}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={status === "sending"} className="self-start">
        {t("submit")}
      </Button>
    </form>
  );
}
