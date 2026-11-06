"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Checkbox, FormField, Input, Select, Textarea } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";
import { trackEvent } from "@/lib/analytics";
import type { SongOption } from "@/lib/data/song-options";
import { licenceRoles, licenceUses } from "@/lib/validation/forms";

type Status = "idle" | "sending" | "sent" | "error";

/**
 * Licence request form (FR-IND-05, FR-IND-06, FR-IND-16). Songs can be pre-filled from `?song=`.
 */
export function LicenceRequestForm({
  songs,
  initialSlugs,
}: {
  songs: ReadonlyArray<SongOption>;
  initialSlugs: ReadonlyArray<string>;
}) {
  const t = useTranslations("industry");
  const locale = useLocale();
  const id = useId();
  const initialIds = useMemo(
    () => songs.filter((song) => initialSlugs.includes(song.slug)).map((song) => song.id),
    [songs, initialSlugs],
  );

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof licenceRoles)[number]>("singer");
  const [organisation, setOrganisation] = useState("");
  const [country, setCountry] = useState("");
  const [selected, setSelected] = useState<string[]>(initialIds);
  const [query, setQuery] = useState("");
  const [use, setUse] = useState<(typeof licenceUses)[number]>("live");
  const [territory, setTerritory] = useState("");
  const [startDate, setStartDate] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>("idle");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return songs.slice(0, 12);
    return songs.filter((song) => `${song.title} ${song.catalogueId}`.toLowerCase().includes(q)).slice(0, 12);
  }, [songs, query]);

  function toggleSong(songId: string, on: boolean) {
    setSelected((current) => (on ? [...new Set([...current, songId])] : current.filter((id) => id !== songId)));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "sending") return;
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = t("errors.required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t("errors.email");
    if (!country.trim()) next.country = t("errors.required");
    if (!consent) next.consent = t("errors.consent");
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setStatus("sending");
    try {
      const response = await fetch("/api/licence-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          role,
          organisation,
          country,
          songIds: selected,
          use,
          territory,
          startDate,
          message,
          consent: true,
          website,
          locale,
        }),
      });
      if (response.status === 422) {
        setErrors({ form: t("errors.invalid") });
        setStatus("idle");
        return;
      }
      if (!response.ok) {
        setStatus("error");
        return;
      }
      trackEvent("licence_request_sent", {});
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="flex items-start gap-4 rounded-card border border-line bg-surface p-5" data-testid="licence-sent">
        <SuccessCheck className="size-10 shrink-0" />
        <div>
          <p className="type-h3">{t("licence.sentTitle")}</p>
          <p className="text-soft">{t("licence.sentText")}</p>
        </div>
      </div>
    );
  }

  return (
    <form id="licence-request" onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="licence-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("fields.name")} htmlFor={`${id}-name`} error={errors.name} required>
          <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} invalid={Boolean(errors.name)} autoComplete="name" />
        </FormField>
        <FormField label={t("fields.email")} htmlFor={`${id}-email`} error={errors.email} required>
          <Input id={`${id}-email`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={Boolean(errors.email)} autoComplete="email" />
        </FormField>
        <FormField label={t("fields.role")} htmlFor={`${id}-role`}>
          <Select id={`${id}-role`} value={role} onChange={(e) => setRole(e.target.value as (typeof licenceRoles)[number])}>
            {licenceRoles.map((value) => (
              <option key={value} value={value}>
                {t(`roles.${value}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={t("fields.organisation")} htmlFor={`${id}-org`}>
          <Input id={`${id}-org`} value={organisation} onChange={(e) => setOrganisation(e.target.value)} autoComplete="organization" />
        </FormField>
        <FormField label={t("fields.country")} htmlFor={`${id}-country`} error={errors.country} required>
          <Input id={`${id}-country`} value={country} onChange={(e) => setCountry(e.target.value)} invalid={Boolean(errors.country)} autoComplete="country-name" />
        </FormField>
        <FormField label={t("fields.use")} htmlFor={`${id}-use`}>
          <Select id={`${id}-use`} value={use} onChange={(e) => setUse(e.target.value as (typeof licenceUses)[number])}>
            {licenceUses.map((value) => (
              <option key={value} value={value}>
                {t(`uses.${value}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={t("fields.territory")} htmlFor={`${id}-territory`}>
          <Input id={`${id}-territory`} value={territory} onChange={(e) => setTerritory(e.target.value)} />
        </FormField>
        <FormField label={t("fields.startDate")} htmlFor={`${id}-start`}>
          <Input id={`${id}-start`} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </FormField>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-card border border-line p-4">
        <legend className="px-1 font-heading font-medium">{t("fields.songs")}</legend>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("fields.songsSearch")}
          aria-label={t("fields.songsSearch")}
        />
        <ul className="flex max-h-48 flex-col gap-2 overflow-y-auto">
          {filtered.map((song) => {
            const checked = selected.includes(song.id);
            return (
              <li key={song.id}>
                <Checkbox
                  id={`${id}-song-${song.id}`}
                  checked={checked}
                  onCheckedChange={(value) => toggleSong(song.id, value)}
                  label={`${song.title} (${song.catalogueId})`}
                />
              </li>
            );
          })}
        </ul>
      </fieldset>

      <FormField label={t("fields.message")} htmlFor={`${id}-message`}>
        <Textarea id={`${id}-message`} value={message} onChange={(e) => setMessage(e.target.value)} rows={5} />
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

      {status === "error" || errors.form ? (
        <p role="alert" className="type-small text-error">
          {errors.form ?? t("errors.failed")}
        </p>
      ) : null}

      <Button type="submit" size="lg" loading={status === "sending"} className="self-start">
        {t("licence.submit")}
      </Button>
    </form>
  );
}
