import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { sendOrderEmail } from "@/lib/email/order-emails";
import { getProvider, parseProvider } from "@/lib/payments";
import { getSiteSettings } from "@/lib/settings";
import { deliveryFrom, handleWebhook } from "@/lib/shop/service";

export const dynamic = "force-dynamic";

/**
 * Payment webhooks (FR-SHOP-06): `/api/webhooks/stripe` and `/api/webhooks/paypal`. The raw body is
 * read as text because the signature is checked against exactly those bytes. A wrong signature is
 * refused with 400; an error answers 500 so the provider sends the event again.
 */
export async function POST(request: Request, context: { params: Promise<{ provider: string }> }) {
  const name = parseProvider((await context.params).provider);
  if (!name) return NextResponse.json({ error: "not found" }, { status: 404 });
  const db = getDb();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  const rawBody = await request.text();
  const settings = await getSiteSettings();
  const outcome = await handleWebhook(db, getProvider(name), rawBody, request.headers, deliveryFrom(settings));
  if (outcome.status !== 200) return NextResponse.json({ error: "rejected" }, { status: outcome.status });

  // The receipt and the link go out right after the payment is confirmed (FR-SHOP-08).
  if (outcome.paidOrderId) await sendOrderEmail(db, outcome.paidOrderId, "receipt");
  return NextResponse.json({ ok: true });
}
