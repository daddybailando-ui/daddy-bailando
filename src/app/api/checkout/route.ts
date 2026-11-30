import { NextResponse } from "next/server";
import { requireSessionApi } from "@/lib/auth/session";
import { upsertAccount } from "@/lib/data/accounts";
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
 * Starts a purchase (FR-SHOP-03). The browser sends song ids or an album slug, formats and consent;
 * the price, files, email and account are decided here. Answers with the payment page address.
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

  if (!supabaseConfigured()) {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
  const auth = await requireSessionApi();
  if (auth instanceof Response) return auth;
  if (!auth.email) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });

  const settings = await getSiteSettings();
  const account = await upsertAccount(
    db,
    {
      authUserId: auth.id,
      email: auth.email,
      name: auth.name,
      avatarUrl: auth.avatarUrl,
    },
    parsed.data.locale,
  );
  const result = await startCheckout(
    db,
    {
      accountId: account.id,
      ...(parsed.data.kind === "album"
        ? { kind: "album" as const, albumSlug: parsed.data.albumSlug }
        : { kind: "songs" as const, items: parsed.data.items }),
      email: account.email,
      locale: parsed.data.locale,
    },
    provider,
    settings,
  );
  if (result.ok) return NextResponse.json({ url: result.url }, { headers: noStore });
  const status =
    result.reason === "not_found"
      ? 404
      : result.reason === "not_for_sale" || result.reason === "album_only"
        ? 409
        : 502;
  return NextResponse.json({ error: result.reason }, { status, headers: noStore });
}
