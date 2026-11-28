import { and, eq, inArray, lte, or, isNull, sql } from "drizzle-orm";
import {
  applyPaymentEvent,
  attachProviderOrder,
  createPendingOrder,
  discardPendingOrder,
  isUuid,
  markRefunded,
  settleOrderFailed,
  settleOrderPaid,
  type DeliverySettings,
  type OrderView,
} from "@/lib/data/orders";
import type { Db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { WebhookSignatureError, type PaymentProvider, type ProviderName } from "@/lib/payments/types";
import { absoluteUrl, localePath } from "@/lib/seo";
import type { SiteSettings } from "@/lib/settings";
import { computeTotals } from "./pricing";

export type CheckoutRequest = {
  accountId: string;
  items: ReadonlyArray<{ songId: string; format: string }>;
  email: string;
  locale: string;
};

export type CheckoutOutcome =
  | { ok: true; url: string; orderId: string }
  | { ok: false; reason: "not_found" | "not_for_sale" | "failed" };

export type ShopSettings = Pick<SiteSettings, "siteUrl" | "pricesIncludeVat" | "vatRatePercent">;

export function deliveryFrom(settings: Pick<SiteSettings, "downloadExpiryDays" | "downloadLimit">): DeliverySettings {
  return { expiryDays: settings.downloadExpiryDays, limit: settings.downloadLimit };
}

/**
 * Starts a purchase (FR-SHOP-03). Everything that matters is decided here: prices and files come
 * from the database, the browser only names songs and formats. The order is saved as "created"
 * and the visitor is sent to the provider's payment page.
 */
export async function startCheckout(
  db: Db,
  request: CheckoutRequest,
  provider: PaymentProvider,
  settings: ShopSettings,
): Promise<CheckoutOutcome> {
  if (
    request.items.length === 0 ||
    request.items.length > 50 ||
    new Set(request.items.map((item) => item.songId)).size !== request.items.length
  ) {
    return { ok: false, reason: "not_for_sale" };
  }
  if (request.items.some((item) => !isUuid(item.songId))) return { ok: false, reason: "not_found" };

  const found = await db
    .select({
      id: songs.id,
      slug: songs.slug,
      title: songs.title,
      priceCents: songs.priceCents,
      formats: songs.formats,
      masterKeys: songs.masterKeys,
      status: songs.status,
      releaseAt: songs.releaseAt,
    })
    .from(songs)
    .where(
      and(
        inArray(songs.id, request.items.map((item) => item.songId)),
        eq(songs.status, "published"),
        or(isNull(songs.releaseAt), lte(songs.releaseAt, sql`now()`)),
      ),
    );
  if (found.length !== request.items.length) return { ok: false, reason: "not_found" };

  const songsById = new Map(found.map((song) => [song.id, song]));
  const lines = request.items.map((item) => {
    const song = songsById.get(item.songId);
    if (!song) return null;
    // A song can only be sold in a format that is offered and whose file is ready (FR-SHOP-15).
    if (!song.formats.includes(item.format) || !song.masterKeys[item.format] || song.priceCents <= 0) return null;
    return { song, format: item.format, totals: computeTotals(song.priceCents, settings.vatRatePercent, settings.pricesIncludeVat) };
  });
  if (lines.some((line) => line === null)) return { ok: false, reason: "not_for_sale" };
  const validLines = lines.filter((line) => line !== null);
  const totalCents = validLines.reduce((sum, line) => sum + line.totals.totalCents, 0);
  const vatCents = validLines.reduce((sum, line) => sum + line.totals.vatCents, 0);
  const firstSong = validLines[0]?.song;
  if (!firstSong) return { ok: false, reason: "not_for_sale" };

  const orderItems = validLines.map((line) => ({
    songId: line.song.id,
    format: line.format,
    priceCents: line.totals.totalCents,
  }));
  const { orderId, orderToken } = await createPendingOrder(db, {
    provider: provider.name,
    email: request.email,
    locale: request.locale,
    accountId: request.accountId,
    items: orderItems,
    amountCents: totalCents,
    vatCents,
  });

  try {
    const created = await provider.createOrder({
      orderRef: orderId,
      email: request.email.trim().toLowerCase(),
      locale: request.locale,
      lines: validLines.map((line) => ({
        title: line.song.title,
        format: line.format,
        amountCents: line.totals.totalCents,
      })),
      totalCents,
      currency: "EUR",
      successUrl: absoluteUrl(settings.siteUrl, localePath(request.locale, `/orders/${orderToken}`)),
      // FR-SHOP-17: a cancelled payment returns with a clear message and no paid order.
      cancelUrl: absoluteUrl(settings.siteUrl, localePath(request.locale, `/songs/${firstSong.slug}?checkout=cancelled`)),
    });
    await attachProviderOrder(db, orderId, created.providerOrderId);
    return { ok: true, url: created.redirectUrl, orderId };
  } catch (error) {
    console.error("[checkout] the provider could not create the order", error);
    await discardPendingOrder(db, orderId);
    return { ok: false, reason: "failed" };
  }
}

export type ConfirmResult = { status: OrderView["status"]; newlyPaid: boolean };

/**
 * For an order that is still waiting: asks the provider whether it has been paid. This is what makes
 * PayPal complete (the capture happens when the visitor comes back) and it covers a slow webhook for
 * Stripe (FR-SHOP-05). Safe to call as often as the page refreshes.
 */
export async function confirmPayment(
  db: Db,
  order: OrderView,
  provider: PaymentProvider,
  delivery: DeliverySettings,
): Promise<ConfirmResult> {
  if (order.status !== "created" || order.providerOrderId.startsWith("pending-")) {
    return { status: order.status, newlyPaid: false };
  }
  try {
    const result = await provider.captureOrder(order.providerOrderId);
    if (result.status === "paid") {
      const settled = await settleOrderPaid(
        db,
        { provider: provider.name, providerOrderId: order.providerOrderId, orderRef: order.id, captureId: result.captureId, amountCents: result.amountCents },
        delivery,
      );
      if (settled.outcome === "paid") return { status: "paid", newlyPaid: true };
      if (settled.outcome === "already_paid") return { status: "paid", newlyPaid: false };
      return { status: order.status, newlyPaid: false };
    }
    if (result.status === "failed") {
      await settleOrderFailed(db, { provider: provider.name, providerOrderId: order.providerOrderId, orderRef: order.id });
      return { status: "failed", newlyPaid: false };
    }
  } catch (error) {
    console.error("[checkout] could not confirm the payment", error);
  }
  return { status: order.status, newlyPaid: false };
}

export type WebhookOutcome =
  | { status: 200; paidOrderId: string | null }
  | { status: 400 }
  | { status: 500 };

/**
 * One webhook call (FR-SHOP-06). The signature is checked first; a wrong one is refused. A repeated
 * event is answered with success and does nothing. An error answers 500 so the provider retries.
 */
export async function handleWebhook(
  db: Db,
  provider: PaymentProvider,
  rawBody: string,
  headers: Headers,
  delivery: DeliverySettings,
): Promise<WebhookOutcome> {
  let event;
  try {
    event = await provider.verifyWebhook(rawBody, headers);
  } catch (error) {
    if (error instanceof WebhookSignatureError) return { status: 400 };
    console.error("[webhook] verification failed", error);
    return { status: 500 };
  }
  if (!event) return { status: 200, paidOrderId: null };
  try {
    const result = await applyPaymentEvent(db, provider.name, event, delivery);
    if (result.handled === "processed" && result.result === "amount_mismatch") {
      console.error(`[webhook] amount mismatch for order ${result.orderId ?? "?"}; check it by hand`);
    }
    return { status: 200, paidOrderId: result.handled === "processed" && result.paid ? result.orderId : null };
  } catch (error) {
    console.error("[webhook] could not apply the event", error);
    return { status: 500 };
  }
}

/** Pays the money back through the provider, then flags the order and cancels its links (FR-SHOP-11). */
export async function refundOrder(
  db: Db,
  order: Pick<OrderView, "id" | "status" | "providerCaptureId">,
  provider: PaymentProvider,
): Promise<{ ok: true } | { ok: false; reason: "not_paid" | "failed" }> {
  if (order.status !== "paid" && order.status !== "disputed") return { ok: false, reason: "not_paid" };
  if (!order.providerCaptureId) return { ok: false, reason: "not_paid" };
  try {
    await provider.refund(order.providerCaptureId);
  } catch (error) {
    console.error("[refund] the provider refused", error);
    return { ok: false, reason: "failed" };
  }
  await markRefunded(db, order.id);
  return { ok: true };
}

export type { ProviderName };
