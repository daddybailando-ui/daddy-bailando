import type { ProviderName } from "@/lib/payments/types";
import type { SongFormat } from "@/lib/types";

export type CheckoutRequest = {
  email: string;
  consent: true;
  provider?: ProviderName;
  locale: string;
} & (
  | { kind: "songs"; items: ReadonlyArray<{ songId: string; format: SongFormat }> }
  | { kind: "album"; albumSlug: string }
);

export type CheckoutResult =
  | { ok: true; url: string }
  | {
      ok: false;
      reason: "unavailable" | "limited" | "not_for_sale" | "album_only" | "invalid" | "failed" | "unauthorized";
    };

/**
 * Starts a purchase. Only the song, the format, the email and the consent go to the server; the
 * price, the account and the files are decided there (PRD section 9). The server answers with the
 * payment page address.
 */
export async function startCheckout(input: CheckoutRequest): Promise<CheckoutResult> {
  try {
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    // 503 means buying is not switched on yet; 404 is a song that cannot be bought in sample mode.
    if (response.status === 404 || response.status === 503) return { ok: false, reason: "unavailable" };
    // 401: the session ended or never existed; the page opens the sign-in dialog.
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    if (response.status === 429) return { ok: false, reason: "limited" };
    if (response.status === 409) {
      const body = (await response.json()) as { error?: unknown };
      return { ok: false, reason: body.error === "album_only" ? "album_only" : "not_for_sale" };
    }
    if (response.status === 422) return { ok: false, reason: "invalid" };
    if (!response.ok) return { ok: false, reason: "failed" };
    const body = (await response.json()) as { url?: unknown };
    return typeof body.url === "string" ? { ok: true, url: body.url } : { ok: false, reason: "failed" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
