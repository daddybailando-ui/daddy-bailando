"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { FormField, Input } from "@/components/ui/Field";
import { SuccessCheck } from "@/components/ui/Misc";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type View = "signin" | "signup" | "verify" | "forgot" | "forgotSent" | "linkSent";
type AuthResponse = { ok?: boolean; error?: string; verify?: boolean; next?: string };
type FieldName = "email" | "password" | "confirmPassword" | "code";
type FieldError = { field: FieldName; message: string };

/**
 * Sign in and sign up (FR-ACC-01). Passwords go to the server over the request and are not kept
 * in browser storage. Google and the email link stay, so an existing account is not asked to register again.
 */
export function SignInForm({
  next,
  callbackFailed = false,
  confirm = null,
  onStart,
}: {
  next: string;
  callbackFailed?: boolean;
  /** An email link waiting for the visitor to press the button. Opening the link does not sign them in. */
  confirm?: { tokenHash: string; type: string } | null;
  /** Called when a sign-in attempt begins. */
  onStart?: () => void;
}) {
  const t = useTranslations("signin");
  const id = useId();
  const [view, setView] = useState<View>("signin");
  const [email, setEmail] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [website, setWebsite] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  function clearSecrets() {
    setPassword("");
    setConfirmPassword("");
  }

  function problem(codeName: string | undefined): string {
    if (codeName === "limited" || codeName === "cooldown") return t("limited");
    if (codeName === "credentials") return t("credentialsError");
    if (codeName === "unverified") return t("unverified");
    if (codeName === "code") return t("codeWrong");
    if (codeName === "mismatch") return t("passwordMismatch");
    if (codeName === "email") return t("passwordIsEmail");
    if (codeName === "invalid") return t("passwordShort");
    return t("failed");
  }

  function emailOk(value: string): boolean {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setFieldError({ field: "email", message: t("emailError") });
      return false;
    }
    setFieldError(null);
    return true;
  }

  function clearFieldError(field: FieldName) {
    setFieldError((current) => (current?.field === field ? null : current));
  }

  function errorFor(field: FieldName): string | undefined {
    return fieldError?.field === field ? fieldError.message : undefined;
  }

  async function post(path: string, body: Record<string, string>): Promise<AuthResponse> {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ next, ...body, website }),
    });
    const payload = (await response.json().catch(() => null)) as AuthResponse | null;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Unreadable auth response");
    }
    if (typeof payload.error !== "string" && payload.ok !== true) {
      throw new Error("Invalid auth response");
    }
    if (!response.ok && typeof payload.error !== "string") {
      throw new Error("Unsuccessful auth response");
    }
    return payload;
  }

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!emailOk(address)) return;
    if (password.length < 8) {
      setFieldError({ field: "password", message: t("passwordShort") });
      return;
    }
    setBusy(true);
    setMessage(null);
    onStart?.();
    try {
      const result = await post("/api/auth/signin", { email: address, password });
      clearSecrets();
      if (result?.ok && result.next) {
        window.location.assign(result.next);
        return;
      }
      if (result?.error === "unverified") {
        setVerificationEmail(address);
        setView("verify");
        setWait(60);
        setMessage(t("unverified"));
      } else if (result?.error === "invalid") {
        setFieldError({ field: "email", message: t("emailError") });
      } else {
        setMessage(problem(result?.error));
      }
    } catch {
      clearSecrets();
      setMessage(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function signUp(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!emailOk(address)) return;
    if (password.length < 8) {
      setFieldError({ field: "password", message: t("passwordShort") });
      return;
    }
    if (password.toLowerCase() === address.toLowerCase()) {
      setFieldError({ field: "password", message: t("passwordIsEmail") });
      return;
    }
    if (password !== confirmPassword) {
      setFieldError({ field: "confirmPassword", message: t("passwordMismatch") });
      return;
    }
    setBusy(true);
    setMessage(null);
    onStart?.();
    try {
      const result = await post("/api/auth/signup", { email: address, password, confirmPassword });
      clearSecrets();
      if (result?.error) {
        if (result.error === "mismatch") {
          setFieldError({ field: "confirmPassword", message: problem(result.error) });
        } else if (result.error === "email") {
          setFieldError({ field: "password", message: problem(result.error) });
        } else if (result.error === "invalid") {
          setFieldError({ field: "password", message: problem(result.error) });
        } else {
          setMessage(problem(result.error));
        }
      } else {
        setVerificationEmail(address);
        setView("verify");
        setWait(60);
        setMessage(t("signupNotice"));
      }
    } catch {
      clearSecrets();
      setMessage(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(code)) {
      setFieldError({ field: "code", message: t("codeError") });
      return;
    }
    setFieldError(null);
    setBusy(true);
    setMessage(null);
    try {
      const result = await post("/api/auth/verify", { email: verificationEmail, code });
      if (result?.ok && result.next) {
        window.location.assign(result.next);
        return;
      }
      if (result?.error === "code") {
        setFieldError({ field: "code", message: problem(result.error) });
      } else {
        setMessage(problem(result?.error));
      }
    } catch {
      setMessage(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy || wait > 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await post("/api/auth/resend", { email: verificationEmail });
      if (result?.error) {
        setMessage(
          result.error === "limited" || result.error === "cooldown"
            ? problem(result.error)
            : t("resendFailed"),
        );
      } else {
        setMessage(t("resendSent"));
      }
      setWait(60);
    } catch {
      setMessage(t("resendFailed"));
      setWait(60);
    } finally {
      setBusy(false);
    }
  }

  async function forgot(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!emailOk(address)) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await post("/api/auth/forgot", { email: address, next: "/reset-password" });
      if (result.ok) setView("forgotSent");
      else setMessage(problem(result.error));
    } catch {
      setMessage(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setGoogleBusy(true);
    onStart?.();
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
      if (error) setMessage(t("failed"));
    } catch {
      setMessage(t("failed"));
    } finally {
      setGoogleBusy(false);
    }
  }

  async function emailLink(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!emailOk(address)) return;
    setBusy(true);
    setMessage(null);
    onStart?.();
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/confirm?next=${encodeURIComponent(next)}`;
      const { error } = await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo: redirectTo } });
      if (error) setMessage(t("failed"));
      else setView("linkSent");
    } catch {
      setMessage(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  const passwordToggle = (
    <Tooltip
      label={showPassword ? t("hidePassword") : t("showPassword")}
      className="absolute right-1 top-1"
    >
      <button
        type="button"
        aria-pressed={showPassword}
        aria-label={showPassword ? t("hidePassword") : t("showPassword")}
        onClick={() => setShowPassword((value) => !value)}
        className="flex size-10 items-center justify-center rounded-pill text-soft transition-colors duration-150 hover:bg-surface hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:bg-raised"
      >
        {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
      </button>
    </Tooltip>
  );

  const trap = (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>
        {t("honeypot")}
        <input tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
      </label>
    </div>
  );

  if (view === "linkSent") {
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

  if (view === "forgotSent") {
    return (
      <div role="status" className="flex flex-col gap-4" data-testid="signin-forgot-sent">
        <SuccessCheck className="size-10" />
        <p className="type-h3">{t("forgotTitle")}</p>
        <p className="text-soft">{t("forgotSent")}</p>
        <Button type="button" variant="secondary" onClick={() => setView("signin")}>
          {t("back")}
        </Button>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-6">
      {callbackFailed ? (
        <p role="alert" className="text-error" data-testid="signin-callback-error">
          {t("callbackError")}
        </p>
      ) : null}

      {confirm ? (
        <form method="post" action="/auth/confirm" className="flex flex-col gap-3" data-testid="signin-confirm">
          <p className="text-soft">{t("confirmText")}</p>
          <input type="hidden" name="token_hash" value={confirm.tokenHash} />
          <input type="hidden" name="type" value={confirm.type} />
          <input type="hidden" name="next" value={next} />
          <Button type="submit" size="lg" className="w-full">
            {t("confirmButton")}
          </Button>
        </form>
      ) : null}

      {view === "verify" ? (
        <form onSubmit={verify} noValidate className="flex flex-col gap-3" aria-label={t("verifyTitle")}>
          <p className="type-h3">{t("verifyTitle")}</p>
          <p className="text-soft">{t("verifyText", { email: verificationEmail })}</p>
          <FormField label={t("codeLabel")} htmlFor={`${id}-code`} error={errorFor("code")} required>
            <Input
              id={`${id}-code`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => {
                clearFieldError("code");
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
              }}
              aria-describedby={errorFor("code") ? `${id}-code-error` : undefined}
              invalid={Boolean(errorFor("code"))}
              required
            />
          </FormField>
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t("verifyButton")}
          </Button>
          <Button type="button" variant="secondary" disabled={busy || wait > 0} onClick={resend}>
            {wait > 0 ? t("resendWait", { seconds: wait }) : t("resend")}
          </Button>
          {message ? (
            <p role="status" className="type-small text-soft">
              {message}
            </p>
          ) : null}
          {trap}
        </form>
      ) : null}

      {view === "forgot" ? (
        <form onSubmit={forgot} noValidate className="flex flex-col gap-3" aria-label={t("forgotTitle")}>
          <p className="type-h3">{t("forgotTitle")}</p>
          <p className="text-soft">{t("forgotText")}</p>
          <FormField label={t("emailLabel")} htmlFor={`${id}-forgot-email`} error={errorFor("email")} required>
            <Input
              id={`${id}-forgot-email`}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(event) => {
                clearFieldError("email");
                setEmail(event.target.value);
              }}
              aria-describedby={errorFor("email") ? `${id}-forgot-email-error` : undefined}
              invalid={Boolean(errorFor("email"))}
              required
            />
          </FormField>
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t("forgotButton")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setView("signin")}>
            {t("back")}
          </Button>
          {message ? (
            <p role="alert" className="type-small text-error">
              {message}
            </p>
          ) : null}
          {trap}
        </form>
      ) : null}

      {view === "signin" || view === "signup" ? (
        <>
          <div role="tablist" aria-label={t("title")} className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              role="tab"
              aria-selected={view === "signin"}
              variant={view === "signin" ? "primary" : "secondary"}
              onClick={() => {
                setView("signin");
                setMessage(null);
                setFieldError(null);
                clearSecrets();
              }}
            >
              {t("tabSignIn")}
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={view === "signup"}
              variant={view === "signup" ? "primary" : "secondary"}
              onClick={() => {
                setView("signup");
                setMessage(null);
                setFieldError(null);
                clearSecrets();
              }}
            >
              {t("tabSignUp")}
            </Button>
          </div>

          <Button size="lg" variant="secondary" loading={googleBusy} onClick={google} className="w-full">
            {t("google")}
          </Button>
          <p aria-hidden="true" className="type-small text-center text-faint">
            {t("or")}
          </p>

          <form
            onSubmit={view === "signup" ? signUp : signIn}
            noValidate
            className="flex flex-col gap-3"
            aria-label={view === "signup" ? t("tabSignUp") : t("tabSignIn")}
          >
            <FormField
              label={t("emailLabel")}
              htmlFor={`${id}-email`}
              error={errorFor("email")}
              required
            >
              <Input
                id={`${id}-email`}
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(event) => {
                  clearFieldError("email");
                  setEmail(event.target.value);
                }}
                aria-describedby={errorFor("email") ? `${id}-email-error` : undefined}
                invalid={Boolean(errorFor("email"))}
                required
              />
            </FormField>
            <FormField
              label={t("passwordLabel")}
              htmlFor={`${id}-password`}
              hint={t("passwordHint")}
              error={errorFor("password")}
              required
            >
              <div className="relative">
                <Input
                  id={`${id}-password`}
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={view === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => {
                    clearFieldError("password");
                    setPassword(event.target.value);
                  }}
                  className="pr-14"
                  aria-describedby={errorFor("password") ? `${id}-password-error` : `${id}-password-hint`}
                  invalid={Boolean(errorFor("password"))}
                  required
                />
                {passwordToggle}
              </div>
            </FormField>
            {view === "signup" ? (
              <FormField label={t("confirmPasswordLabel")} htmlFor={`${id}-confirm`} error={errorFor("confirmPassword")} required>
                <Input
                  id={`${id}-confirm`}
                  type={showPassword ? "text" : "password"}
                  name="confirmPassword"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => {
                    clearFieldError("confirmPassword");
                    setConfirmPassword(event.target.value);
                  }}
                  aria-describedby={errorFor("confirmPassword") ? `${id}-confirm-error` : undefined}
                  invalid={Boolean(errorFor("confirmPassword"))}
                  required
                />
              </FormField>
            ) : null}
            <Button type="submit" size="lg" loading={busy} className="w-full">
              {view === "signup" ? t("signUpButton") : t("signInButton")}
            </Button>
            {view === "signin" ? (
              <button
                type="button"
                onClick={() => {
                  setView("forgot");
                  setMessage(null);
                  setFieldError(null);
                  clearSecrets();
                }}
                className="type-small self-start rounded-input text-soft underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {t("forgot")}
              </button>
            ) : null}
            {message ? (
              <p role="alert" className="type-small text-error">
                {message}
              </p>
            ) : null}
            {trap}
          </form>

          <form onSubmit={emailLink} noValidate className="flex flex-col gap-3" aria-label={t("emailForm")}>
            <Button type="submit" variant="ghost" loading={busy} className="w-full">
              {t("emailButton")}
            </Button>
          </form>
        </>
      ) : null}
    </div>
  );
}
