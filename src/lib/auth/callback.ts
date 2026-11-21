import { safeNextPath } from "./next";

const FLOW_ID = /^[a-zA-Z0-9_-]{8,64}$/;
const TOKEN_HASH = /^[A-Za-z0-9_-]{16,512}$/;
const EMAIL_OTP_TYPES = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;

export type EmailLinkType = (typeof EMAIL_OTP_TYPES)[number];

/** Language prefix carried by the page the visitor asked to return to. */
export function localePrefix(path: string): "" | "/de" | "/es" | "/fr" {
  const match = /^\/(de|es|fr)(?:\/|$)/.exec(path);
  if (match?.[1] === "de" || match?.[1] === "es" || match?.[1] === "fr") return `/${match[1]}`;
  return "";
}

export function localeOf(path: string): "en" | "de" | "es" | "fr" {
  const prefix = localePrefix(path);
  if (prefix === "/de") return "de";
  if (prefix === "/es") return "es";
  if (prefix === "/fr") return "fr";
  return "en";
}

/** Where a rejected sign-in link goes (FR-ACC-01). Admin stays on its own page. */
export function signInErrorPath(nextRaw: string | null): string {
  const next = safeNextPath(nextRaw);
  if (next === "/admin" || next.startsWith("/admin/")) return "/admin/login?error=callback";
  const params = new URLSearchParams({ error: "callback", next });
  return `${localePrefix(next)}/signin?${params.toString()}`;
}

/**
 * The sign-in page that holds an email link until the visitor presses the button.
 * Opening the link must not use it up (mail programs fetch links on their own).
 */
export function signInConfirmPath(nextRaw: string | null, tokenHash: string, type: string): string {
  const next = safeNextPath(nextRaw);
  const params = new URLSearchParams({ token_hash: tokenHash, type, next });
  return `${localePrefix(next)}/signin?${params.toString()}`;
}

export function pkceFlowId(value: string | null): string | undefined {
  return value && FLOW_ID.test(value) ? value : undefined;
}

export function emailOtpType(value: string | null): EmailLinkType | null {
  return EMAIL_OTP_TYPES.find((type) => type === value) ?? null;
}

export function emailTokenHash(value: string | null): string | null {
  return value && TOKEN_HASH.test(value) ? value : null;
}
