"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Status = "idle" | "google" | "sending" | "sent" | "error";
type Failure = "rate" | "generic";

function failureOf(error: { message?: string; code?: string } | null): Failure {
  const detail = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  return detail.includes("rate limit") || detail.includes("over_email_send_rate_limit") ? "rate" : "generic";
}

/**
 * Listener sign-in: Google or an email link, no passwords (FR-ACC-01). `next` is a same-site path
 * chosen by the server; the callback route checks it again.
 */
export function SignInForm({
  next,
  callbackFailed = false,
  onStart,
}: {
  next: string;
  callbackFailed?: boolean;
  /** Called when a sign-in attempt begins (Google chosen or email link requested). */
  onStart?: () => void;
}) {
  const t = useTranslations("signin");
  const id = useId();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [status, setStatus] = useState<Status>("idle");
  const [failure, setFailure] = useState<Failure>("generic");

  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    setStatus("google");
    onStart?.();
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
      if (error) setStatus("error");
    } catch {
      setStatus("error");
    }
  }

  async function emailLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setEmailError(t("emailError"));
      return;
    }
    setEmailError(undefined);
    setStatus("sending");
    onStart?.();
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo: redirectTo() } });
      if (error) {
        setFailure(failureOf(error));
        setStatus("error");
      } else {
        setStatus("sent");
      }
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="flex items-start gap-4 rounded-card border border-line bg-surface p-5" data-testid="signin-sent">
        <SuccessCheck className="size-10 shrink-0" />
        <div>
          <p className="type-h3">{t("sentTitle")}</p>
          <p className="text-soft">{t("sentText", { email: email.trim() })}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {callbackFailed ? (
        <p role="alert" className="text-error" data-testid="signin-callback-error">
          {t("callbackError")}
        </p>
      ) : null}

      <Button size="lg" variant="secondary" loading={status === "google"} onClick={google} className="w-full">
        {t("google")}
      </Button>

      <p aria-hidden="true" className="type-small text-center text-faint">
        {t("or")}
      </p>

      <form onSubmit={emailLink} noValidate className="flex flex-col gap-3" aria-label={t("emailForm")}>
        <FormField label={t("emailLabel")} htmlFor={`${id}-email`} error={emailError} required>
          <Input
            id={`${id}-email`}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            invalid={Boolean(emailError)}
            aria-describedby={emailError ? `${id}-email-error` : undefined}
            required
          />
        </FormField>
        <Button type="submit" size="lg" loading={status === "sending"} className="w-full">
          {status === "sending" ? t("sending") : t("emailButton")}
        </Button>
      </form>

      {status === "error" ? (
        <p role="alert" className="type-small text-error">
          {failure === "rate" ? t("rateLimit") : t("failed")}
        </p>
      ) : null}
    </div>
  );
}
