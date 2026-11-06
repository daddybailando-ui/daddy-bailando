"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";

type Option = { id: string; label: string };
type FieldErrors = Partial<Record<"songId" | "playedOn" | "plays" | "programme", string>>;

/** FR-IND-11 play report form: field errors beside the field, a clear success state, keyboard friendly (FR-IND-16). */
export function PlayReportForm({ songs, today }: { songs: ReadonlyArray<Option>; today: string }) {
  const t = useTranslations("stations");
  const router = useRouter();
  const uid = useId();
  const [songId, setSongId] = useState("");
  const [playedOn, setPlayedOn] = useState(today);
  const [plays, setPlays] = useState("1");
  const [programme, setProgramme] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSaved(false);
    setGeneral(null);

    const next: FieldErrors = {};
    if (!songId) next.songId = t("reportErrorSong");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(playedOn)) next.playedOn = t("reportErrorDate");
    const count = Number(plays);
    if (!Number.isInteger(count) || count < 1 || count > 1000) next.plays = t("reportErrorPlays");
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      const response = await fetch("/api/stations/play-report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ songId, playedOn, plays: count, programme: programme.trim() || undefined }),
      });
      if (response.ok) {
        setSaved(true);
        setSongId("");
        setPlays("1");
        setProgramme("");
        router.refresh();
        return;
      }
      if (response.status === 429) {
        setGeneral(t("reportErrorLimited"));
        return;
      }
      const data = (await response.json().catch(() => ({}))) as { fields?: string[] };
      const server: FieldErrors = {};
      if (data.fields?.includes("songId")) server.songId = t("reportErrorSong");
      if (data.fields?.includes("playedOn")) server.playedOn = t("reportErrorDate");
      if (data.fields?.includes("plays")) server.plays = t("reportErrorPlays");
      if (data.fields?.includes("programme")) server.programme = t("reportErrorProgramme");
      setErrors(server);
      if (Object.keys(server).length === 0) setGeneral(t("reportErrorGeneral"));
    } catch {
      setGeneral(t("reportErrorGeneral"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-label={t("reportTitle")} data-testid="play-report-form">
      <FormField label={t("reportSong")} htmlFor={`${uid}-song`} error={errors.songId} required>
        <Select
          id={`${uid}-song`}
          value={songId}
          invalid={Boolean(errors.songId)}
          aria-describedby={errors.songId ? `${uid}-song-error` : undefined}
          onChange={(event) => setSongId(event.target.value)}
        >
          <option value="">{t("reportChoose")}</option>
          {songs.map((song) => (
            <option key={song.id} value={song.id}>
              {song.label}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("reportDate")} htmlFor={`${uid}-date`} error={errors.playedOn} required>
          <Input
            id={`${uid}-date`}
            type="date"
            value={playedOn}
            invalid={Boolean(errors.playedOn)}
            aria-describedby={errors.playedOn ? `${uid}-date-error` : undefined}
            onChange={(event) => setPlayedOn(event.target.value)}
          />
        </FormField>
        <FormField label={t("reportPlays")} htmlFor={`${uid}-plays`} error={errors.plays} required>
          <Input
            id={`${uid}-plays`}
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            value={plays}
            invalid={Boolean(errors.plays)}
            aria-describedby={errors.plays ? `${uid}-plays-error` : undefined}
            onChange={(event) => setPlays(event.target.value)}
          />
        </FormField>
      </div>
      <FormField label={t("reportProgramme")} htmlFor={`${uid}-programme`} error={errors.programme}>
        <Input
          id={`${uid}-programme`}
          value={programme}
          maxLength={120}
          invalid={Boolean(errors.programme)}
          aria-describedby={errors.programme ? `${uid}-programme-error` : undefined}
          onChange={(event) => setProgramme(event.target.value)}
        />
      </FormField>
      {general ? (
        <p role="alert" className="text-error">
          {general}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="flex items-center gap-2 text-success" data-testid="play-report-saved">
          <SuccessCheck className="size-6" />
          {t("reportSaved")}
        </p>
      ) : null}
      <div>
        <Button type="submit" loading={busy}>
          {busy ? t("reportSending") : t("reportSubmit")}
        </Button>
      </div>
    </form>
  );
}
