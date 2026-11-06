import { after } from "next/server";
import type { AnalyticsEvent } from "./analytics";

/**
 * Sends a Plausible event from the server for things that never run browser code, such as a short
 * link redirect (PRD section 15). It runs after the response so visitors never wait for it, does
 * nothing when `PLAUSIBLE_DOMAIN` is not set, and ignores every failure.
 */
export function serverEvent(
  request: Request,
  name: AnalyticsEvent,
  props?: Record<string, string | number | boolean>,
): void {
  const domain = process.env.PLAUSIBLE_DOMAIN;
  if (!domain) return;
  const headers = new Headers({ "Content-Type": "application/json" });
  const userAgent = request.headers.get("user-agent");
  const forwarded = request.headers.get("x-forwarded-for");
  if (userAgent) headers.set("User-Agent", userAgent);
  if (forwarded) headers.set("X-Forwarded-For", forwarded);

  after(async () => {
    try {
      await fetch("https://plausible.io/api/event", {
        method: "POST",
        headers,
        body: JSON.stringify({ name, url: request.url, domain, ...(props ? { props } : {}) }),
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      // Analytics must never break a page.
    }
  });
}
