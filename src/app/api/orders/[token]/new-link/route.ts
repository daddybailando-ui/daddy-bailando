import { NextResponse } from "next/server";
import { getOrderByToken, issueDownloadLinks } from "@/lib/data/orders";
import { getDb } from "@/lib/db/client";
import { sendOrderEmail } from "@/lib/email/order-emails";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { getSiteSettings } from "@/lib/settings";
import { deliveryFrom } from "@/lib/shop/service";
import { looksLikeToken } from "@/lib/shop/tokens";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/**
 * "Get a new link" on the order page (FR-SHOP-10): makes fresh links, cancels the old ones and emails
 * them to the address that paid. The page shows the new links too, so a slow email does not strand
 * the buyer. Three requests an hour per order keeps it from being used to flood an inbox.
 */
export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  const { token } = await context.params;
  if (!looksLikeToken(token)) return NextResponse.json({ error: "not found" }, { status: 404, headers: noStore });

  const db = getDb();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
  if (await isRateLimited(`new-link:${clientKey(request)}`, 20, 60 * 60_000)) {
    return NextResponse.json({ error: "limited" }, { status: 429, headers: noStore });
  }

  const order = await getOrderByToken(db, token);
  if (!order) return NextResponse.json({ error: "not found" }, { status: 404, headers: noStore });
  if (order.status !== "paid") return NextResponse.json({ error: "not paid" }, { status: 409, headers: noStore });
  if (await isRateLimited(`new-link-order:${order.id}`, 3, 60 * 60_000)) {
    return NextResponse.json({ error: "limited" }, { status: 429, headers: noStore });
  }

  const settings = await getSiteSettings();
  await issueDownloadLinks(db, order.id, deliveryFrom(settings));
  const result = await sendOrderEmail(db, order.id, "new-link");
  return NextResponse.json({ ok: true, sent: result.sent }, { headers: noStore });
}
