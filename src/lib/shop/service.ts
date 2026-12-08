import { and, asc, eq, inArray, lte, or, isNull, sql } from "drizzle-orm";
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
import { collectionSongs, collections, songs } from "@/lib/db/schema";
import { WebhookSignatureError, type PaymentProvider, type ProviderName } from "@/lib/payments/types";
import { absoluteUrl, localePath } from "@/lib/seo";
import type { SiteSettings } from "@/lib/settings";
import { downloadKey, selectAlbumDownloadFormats } from "./album-formats";
import { computeTotals } from "./pricing";
import { ALBUM_PRICE_CENTS, allocatePrice, PURCHASE_CURRENCY, SINGLE_PRICE_CENTS } from "./prices";

type CheckoutRequestBase = {
  accountId: string;
  email: string;
  locale: string;
};

export type CheckoutRequest = CheckoutRequestBase &
  (
    | { kind: "songs"; items: ReadonlyArray<{ songId: string; format: string }> }
    | { kind: "album"; albumSlug: string }
  );

export type CheckoutOutcome =
  | { ok: true; url: string; orderId: string }
  | { ok: false; reason: "not_found" | "not_for_sale" | "album_only" | "failed" };

export type ShopSettings = Pick<SiteSettings, "siteUrl" | "pricesIncludeVat" | "vatRatePercent">;

export function deliveryFrom(settings: Pick<SiteSettings, "downloadExpiryDays" | "downloadLimit">): DeliverySettings {
  return { expiryDays: settings.downloadExpiryDays, limit: settings.downloadLimit };
}

/**
 * Starts a purchase (FR-SHOP-03, decision 80). Everything that matters is decided here: prices and
 * files come from the database, the browser only names songs and formats. A published track is
 * EUR 1.29 even when it also sits on an album; a complete album is EUR 9.90. The order is saved as
 * "created" and the visitor is sent to the provider's payment page.
 */
export async function startCheckout(
  db: Db,
  request: CheckoutRequest,
  provider: PaymentProvider,
  settings: ShopSettings,
): Promise<CheckoutOutcome> {
  const vatRate = settings.vatRatePercent;
  let purchaseAlbum: { slug: string; title: string } | null = null;
  let validLines: Array<{
    song: { id: string; slug: string; title: string };
    format: string;
    priceCents: number;
  }>;
  let providerLines: Array<{ title: string; format: string; amountCents: number }>;
  let totalCents: number;
  let vatCents: number;

  if (request.kind === "album") {
    if (!/^[a-z0-9][a-z0-9-]{0,199}$/.test(request.albumSlug) || request.albumSlug === "singles") {
      return { ok: false, reason: "not_found" };
    }
    const [albumRow] = await db
      .select({ id: collections.id, slug: collections.slug, title: collections.title })
      .from(collections)
      .where(eq(collections.slug, request.albumSlug))
      .limit(1);
    if (!albumRow) return { ok: false, reason: "not_found" };

    const albumTracks = await db
      .select({
        id: songs.id,
        slug: songs.slug,
        title: songs.title,
        status: songs.status,
        releaseAt: songs.releaseAt,
        formats: songs.formats,
        masterKeys: songs.masterKeys,
      })
      .from(collectionSongs)
      .innerJoin(songs, eq(songs.id, collectionSongs.songId))
      .where(eq(collectionSongs.collectionId, albumRow.id))
      .orderBy(asc(collectionSongs.position), asc(songs.title));
    const now = Date.now();
    if (
      albumTracks.length === 0 ||
      albumTracks.some(
        (track) =>
          track.status !== "published" ||
          (track.releaseAt !== null && track.releaseAt.getTime() > now),
      )
    ) {
      return { ok: false, reason: "not_for_sale" };
    }
    const formats = selectAlbumDownloadFormats(albumTracks);
    if (!formats) return { ok: false, reason: "not_for_sale" };

    purchaseAlbum = { slug: albumRow.slug, title: albumRow.title };
    const allocations = allocatePrice(ALBUM_PRICE_CENTS, formats.length);
    validLines = formats.map(({ track: song, format }, index) => ({
      song,
      format,
      priceCents: allocations[index] ?? 0,
    }));
    providerLines = [{ title: albumRow.title, format: "album download", amountCents: ALBUM_PRICE_CENTS }];
    totalCents = ALBUM_PRICE_CENTS;
    vatCents = computeTotals(ALBUM_PRICE_CENTS, vatRate, true).vatCents;
  } else {
    if (
      request.items.length === 0 ||
      request.items.length > 50 ||
      new Set(request.items.map((item) => item.songId)).size !== request.items.length
    ) {
      return { ok: false, reason: "not_for_sale" };
    }
    if (request.items.some((item) => !isUuid(item.songId))) return { ok: false, reason: "not_found" };

    const songIds = request.items.map((item) => item.songId);
    const found = await db
      .select({
        id: songs.id,
        slug: songs.slug,
        title: songs.title,
        formats: songs.formats,
        masterKeys: songs.masterKeys,
        originalKey: songs.originalKey,
        status: songs.status,
        releaseAt: songs.releaseAt,
      })
      .from(songs)
      .where(
        and(
          inArray(songs.id, songIds),
          eq(songs.status, "published"),
          or(isNull(songs.releaseAt), lte(songs.releaseAt, sql`now()`)),
        ),
      );
    if (found.length !== request.items.length) return { ok: false, reason: "not_found" };

    const songsById = new Map(found.map((song) => [song.id, song]));
    const lines = request.items.map((item) => {
      const song = songsById.get(item.songId);
      if (!song) return null;
      if (!downloadKey(song, item.format)) return null;
      return { song, format: item.format, priceCents: SINGLE_PRICE_CENTS };
    });
    if (lines.some((line) => line === null)) return { ok: false, reason: "not_for_sale" };
    validLines = lines.filter((line) => line !== null);
    if (validLines.length === 0) return { ok: false, reason: "not_for_sale" };
    const itemTotals = validLines.map(() => computeTotals(SINGLE_PRICE_CENTS, vatRate, true));
    totalCents = itemTotals.reduce((sum, totals) => sum + totals.totalCents, 0);
    vatCents = itemTotals.reduce((sum, totals) => sum + totals.vatCents, 0);
    providerLines = validLines.map((line) => ({
      title: line.song.title,
      format: line.format,
      amountCents: line.priceCents,
    }));
  }

  const firstSong = validLines[0]?.song;
  if (!firstSong) return { ok: false, reason: "not_for_sale" };
  const orderItems = validLines.map((line) => ({
    songId: line.song.id,
    format: line.format,
    priceCents: line.priceCents,
  }));
  const { orderId, orderToken } = await createPendingOrder(db, {
    provider: provider.name,
    email: request.email,
    locale: request.locale,
    accountId: request.accountId,
    items: orderItems,
    amountCents: totalCents,
    vatCents,
    albumSlug: purchaseAlbum?.slug ?? null,
    albumTitle: purchaseAlbum?.title ?? null,
  });

  try {
    const created = await provider.createOrder({
      orderRef: orderId,
      email: request.email.trim().toLowerCase(),
      locale: request.locale,
      lines: providerLines,
      totalCents,
      currency: PURCHASE_CURRENCY,
      successUrl: absoluteUrl(settings.siteUrl, localePath(request.locale, `/orders/${orderToken}`)),
      // FR-SHOP-17: a cancelled payment returns with a clear message and no paid order.
      cancelUrl: absoluteUrl(
        settings.siteUrl,
        localePath(
          request.locale,
          purchaseAlbum
            ? `/collections/${purchaseAlbum.slug}?checkout=cancelled`
            : `/songs/${firstSong.slug}?checkout=cancelled`,
        ),
      ),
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
    // PayPal captures after approval (FR-SHOP-05). The order page does this on return; the
    // CHECKOUT.ORDER.APPROVED webhook covers a visitor who never comes back (decision 22).
    if (event.type === "approved") {
      if (!event.providerOrderId) return { status: 200, paidOrderId: null };
      const capture = await provider.captureOrder(event.providerOrderId);
      if (capture.status !== "paid") return { status: 200, paidOrderId: null };
      event = {
        ...event,
        type: "paid" as const,
        captureId: capture.captureId,
        amountCents: capture.amountCents,
      };
    }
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
