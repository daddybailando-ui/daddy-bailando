"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";

/** New password after the reset link has signed the listener in (FR-ACC-01). */
export function ResetPasswordForm() {
  const t = useTranslations("signin");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passwordsMismatch, setPasswordsMismatch] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (password.length < 8) {
      setError(t("passwordShort"));
      setPasswordsMismatch(false);
      return;
    }
    if (password !== confirmPassword) {
      setError(t("passwordMismatch"));
      setPasswordsMismatch(true);
      return;
    }
    setBusy(true);
    setError(null);
    setPasswordsMismatch(false);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmPassword }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      setPassword("");
      setConfirmPassword("");
      if (payload?.ok) {
        setDone(true);
        return;
      }
      setError(payload?.error === "limited" ? t("limited") : t("failed"));
      setPasswordsMismatch(false);
    } catch {
      setPassword("");
      setConfirmPassword("");
      setError(t("failed"));
      setPasswordsMismatch(false);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <SuccessCheck className="size-10" />
        <p className="text-soft">{t("resetDone")}</p>
        <Button href="/account">{t("signInButton")}</Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <FormField label={t("passwordLabel")} htmlFor="reset-password" hint={t("passwordHint")} error={error ?? undefined} required>
        <Input
          id="reset-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setError(null);
            setPasswordsMismatch(false);
          }}
          aria-describedby={error ? "reset-password-error" : "reset-password-hint"}
          invalid={Boolean(error)}
          required
        />
      </FormField>
      <FormField label={t("confirmPasswordLabel")} htmlFor="reset-confirm" required>
        <Input
          id="reset-confirm"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => {
            setConfirmPassword(event.target.value);
            setError(null);
            setPasswordsMismatch(false);
          }}
          aria-describedby={passwordsMismatch ? "reset-password-error" : undefined}
          invalid={passwordsMismatch}
          required
        />
      </FormField>
      <Button type="submit" size="lg" loading={busy} className="w-full">
        {t("resetButton")}
      </Button>
    </form>
  );
}
