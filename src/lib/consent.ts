/**
 * Cookie choice (PRD section 15). Plausible needs no cookies and always runs; anything optional
 * (ads, Google features) stays blocked until the visitor accepts. The choice is stored in one
 * first-party cookie so the server can read it too.
 */
export const CONSENT_COOKIE = "db_consent";
export const CONSENT_DAYS = 180;

export type ConsentChoice = "accepted" | "rejected";

export function parseConsent(cookieHeader: string): ConsentChoice | null {
  for (const part of cookieHeader.split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === CONSENT_COOKIE) return value === "accepted" || value === "rejected" ? value : null;
  }
  return null;
}

export function consentCookie(choice: ConsentChoice): string {
  const maxAge = CONSENT_DAYS * 24 * 60 * 60;
  return `${CONSENT_COOKIE}=${choice}; Max-Age=${maxAge}; Path=/; SameSite=Lax`;
}
