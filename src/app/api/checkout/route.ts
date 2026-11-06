import { NextResponse } from "next/server";
import { requireSessionApi } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { isSameOrigin } from "@/lib/http";
import { configuredProviders, getProvider } from "@/lib/payments";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { getSiteSettings } from "@/lib/settings";
import { startCheckout } from "@/lib/shop/service";
import { supabaseConfigured } from "@/lib/supabase/server";
import { linkSecretConfigured } from "@/lib/shop/tokens";
import { checkoutSchema } from "@/lib/validation/checkout";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/**
 * Starts a purchase (FR-SHOP-03). The browser sends the song, the format, the email and the consent;
 * the price, the file and the account are decided here. Answers with the payment page address.
 * 503 means buying is not switched on yet (no database, no provider keys or no link secret).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  // Ten attempts in ten minutes per visitor on a live site; development and tests are left alone.
  const limit = process.env.NODE_ENV === "production" ? 10 : 1000;
  if (await isRateLimited(`checkout:${clientKey(request)}`, limit, 10 * 60_000)) {
    return NextResponse.json({ error: "limited" }, { status: 429, headers: noStore });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400, headers: noStore });
  }
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => String(issue.path[0] ?? "form"));
    return NextResponse.json({ error: "invalid", fields: [...new Set(fields)] }, { status: 422, headers: noStore });
  }

  const db = getDb();
  const available = configuredProviders();
  const name = parsed.data.provider ?? available[0];
  // Outside production the link secret is made up per process; in production it must be set.
  const secretMissing = process.env.NODE_ENV === "production" && !linkSecretConfigured();
  if (!db || !name || secretMissing) {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
  const provider = getProvider(name);
  if (!provider.configured()) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });

  const settings = await getSiteSettings();
  // Buying needs a verified session while the setting is on and sign-in is set up. The receipt goes to
  // the account's own address, never to one typed into the request.
  let email = parsed.data.email;
  if (settings.requireSignInToBuy && supabaseConfigured()) {
    const auth = await requireSessionApi();
    if (auth instanceof Response) return auth;
    if (auth.email) email = auth.email;
  }
  const result = await startCheckout(
    db,
    { songId: parsed.data.songId, format: parsed.data.format, email, locale: parsed.data.locale },
    provider,
    settings,
  );
  if (result.ok) return NextResponse.json({ url: result.url }, { headers: noStore });
  const status = result.reason === "not_found" ? 404 : result.reason === "not_for_sale" ? 409 : 502;
  return NextResponse.json({ error: result.reason }, { status, headers: noStore });
}
