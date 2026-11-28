import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { downloadTokens, orders, songs, webhookEvents } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { PaymentEvent } from "@/lib/payments/types";
import {
  applyPaymentEvent,
  attachProviderOrder,
  cancelDownloadLinks,
  consumeDownload,
  createPendingOrder,
  discardPendingOrder,
  extendDownloadLinks,
  getOrderById,
  getOrderByToken,
  issueDownloadLinks,
  listOrdersAdmin,
  markRefunded,
  purgeAbandonedOrders,
  settleOrderPaid,
} from "./orders";

const DELIVERY = { expiryDays: 7, limit: 5 };

describe("orders, payments and downloads (FR-SHOP-05 to 11)", () => {
  let db: Db;
  let songId: string;
  let bareSongId: string;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDb();
    const base = { rightsHolder: "Daddy Bailando", lengthSeconds: 200, status: "published" as const, style: "Reggae" };
    const [song] = await db
      .insert(songs)
      .values({ ...base, slug: "island-reggae", catalogueId: "DB-001", title: "Island Reggae", masterKeys: { m4a: "masters/a/island-reggae.m4a", mp3: "masters/a/island-reggae.mp3" } })
      .returning({ id: songs.id });
    const [bare] = await db
      .insert(songs)
      .values({ ...base, slug: "no-master", catalogueId: "DB-002", title: "No Master" })
      .returning({ id: songs.id });
    songId = song?.id ?? "";
    bareSongId = bare?.id ?? "";
  }, 60_000);

  async function newOrder(options: { song?: string; format?: string; email?: string } = {}) {
    counter += 1;
    const created = await createPendingOrder(db, {
      provider: "stripe",
      email: options.email ?? `Buyer${counter}@Example.com`,
      locale: "en",
      accountId: null,
      items: [{ songId: options.song ?? songId, format: options.format ?? "m4a", priceCents: 149 }],
      amountCents: 149,
      vatCents: 24,
    });
    const providerOrderId = `cs_test_${counter}`;
    await attachProviderOrder(db, created.orderId, providerOrderId);
    return { ...created, providerOrderId, captureId: `pi_test_${counter}` };
  }

  async function paidOrder(options: { song?: string; format?: string; email?: string } = {}) {
    const order = await newOrder(options);
    await settleOrderPaid(db, { provider: "stripe", providerOrderId: order.providerOrderId, captureId: order.captureId, amountCents: 149 }, DELIVERY);
    return order;
  }

  const eventFor = (order: { providerOrderId: string; captureId: string }, type: PaymentEvent["type"], eventId: string): PaymentEvent => ({
    eventId,
    rawType: `test.${type}`,
    type,
    providerOrderId: type === "paid" || type === "failed" ? order.providerOrderId : null,
    captureId: type === "failed" ? null : order.captureId,
    orderRef: null,
    amountCents: type === "paid" ? 149 : null,
  });

  it("saves a created order with the price from the server and a hashed private token", async () => {
    const order = await newOrder();
    const view = await getOrderByToken(db, order.orderToken);
    expect(view?.status).toBe("created");
    expect(view?.email).toBe(`buyer${counter}@example.com`);
    expect(view?.amountCents).toBe(149);
    expect(view?.items).toHaveLength(1);
    expect(view?.items[0]?.title).toBe("Island Reggae");
    expect(view?.items[0]?.download).toBeNull();
    expect(view?.number).toMatch(/^DB-\d{8}-[0-9A-F]{6}$/);
    const [row] = await db.select().from(orders).where(eq(orders.id, order.orderId));
    expect(row?.tokenHash).not.toBe(order.orderToken);
    expect(await getOrderByToken(db, "x".repeat(43))).toBeNull();
    expect((await getOrderById(db, order.orderId))?.id).toBe(order.orderId);
    expect(await getOrderById(db, "not-a-uuid")).toBeNull();
  });

  it("removes an order that never reached the payment page", async () => {
    const order = await newOrder();
    await discardPendingOrder(db, order.orderId);
    expect(await getOrderById(db, order.orderId)).toBeNull();
  });

  it("marks the order paid once and creates one link per item (FR-SHOP-05, FR-SHOP-09)", async () => {
    const order = await newOrder();
    const first = await settleOrderPaid(db, { provider: "stripe", providerOrderId: order.providerOrderId, captureId: order.captureId, amountCents: 149 }, DELIVERY);
    expect(first.outcome).toBe("paid");
    const view = await getOrderByToken(db, order.orderToken);
    expect(view?.status).toBe("paid");
    const download = view?.items[0]?.download;
    expect(download?.usable).toBe(true);
    expect(download?.downloadsLeft).toBe(5);
    const days = ((download?.expiresAt.getTime() ?? 0) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);

    const again = await settleOrderPaid(db, { provider: "stripe", providerOrderId: order.providerOrderId, captureId: order.captureId, amountCents: 149 }, DELIVERY);
    expect(again.outcome).toBe("already_paid");
    expect(await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, order.orderId))).toHaveLength(1);
  });

  it("two payment confirmations at the same moment still make one set of links", async () => {
    const order = await newOrder();
    const lookup = { provider: "stripe" as const, providerOrderId: order.providerOrderId, captureId: order.captureId, amountCents: 149 };
    const results = await Promise.all([settleOrderPaid(db, lookup, DELIVERY), settleOrderPaid(db, lookup, DELIVERY)]);
    expect(results.filter((result) => result.outcome === "paid")).toHaveLength(1);
    expect(await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, order.orderId))).toHaveLength(1);
  });

  it("does not deliver when the paid amount is not the order amount", async () => {
    const order = await newOrder();
    const result = await settleOrderPaid(db, { provider: "stripe", providerOrderId: order.providerOrderId, captureId: order.captureId, amountCents: 1 }, DELIVERY);
    expect(result.outcome).toBe("amount_mismatch");
    expect((await getOrderByToken(db, order.orderToken))?.status).toBe("created");
  });

  it("finds an order by the reference given at creation", async () => {
    const order = await newOrder();
    const result = await settleOrderPaid(db, { provider: "stripe", orderRef: order.orderId, captureId: order.captureId, amountCents: null }, DELIVERY);
    expect(result).toEqual({ outcome: "paid", orderId: order.orderId });
  });

  it("handles the same webhook event only once (FR-SHOP-06)", async () => {
    const order = await newOrder();
    const event = eventFor(order, "paid", `evt_${order.orderId}`);
    const first = await applyPaymentEvent(db, "stripe", event, DELIVERY);
    const second = await applyPaymentEvent(db, "stripe", event, DELIVERY);
    expect(first).toMatchObject({ handled: "processed", paid: true, orderId: order.orderId });
    expect(second).toEqual({ handled: "duplicate" });
    expect(await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, order.orderId))).toHaveLength(1);
    expect(await db.select().from(webhookEvents).where(eq(webhookEvents.eventId, event.eventId))).toHaveLength(1);
  });

  it("a different event for an order that is already paid does not pay twice", async () => {
    const order = await paidOrder();
    const result = await applyPaymentEvent(db, "stripe", eventFor(order, "paid", `evt_second_${order.orderId}`), DELIVERY);
    expect(result).toMatchObject({ handled: "processed", paid: false, result: "already_paid" });
    expect(await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, order.orderId))).toHaveLength(1);
  });

  it("an event for an unknown payment is recorded and changes nothing", async () => {
    const result = await applyPaymentEvent(
      db,
      "stripe",
      { eventId: "evt_unknown", rawType: "test.paid", type: "paid", providerOrderId: "cs_unknown", captureId: "pi_unknown", orderRef: null, amountCents: 149 },
      DELIVERY,
    );
    expect(result).toMatchObject({ handled: "processed", orderId: null, paid: false });
  });

  it("a failed payment marks only an order that was waiting (FR-SHOP-07)", async () => {
    const waiting = await newOrder();
    await applyPaymentEvent(db, "stripe", eventFor(waiting, "failed", `evt_fail_${waiting.orderId}`), DELIVERY);
    expect((await getOrderByToken(db, waiting.orderToken))?.status).toBe("failed");

    const paid = await paidOrder();
    await applyPaymentEvent(db, "stripe", eventFor(paid, "failed", `evt_fail_${paid.orderId}`), DELIVERY);
    expect((await getOrderByToken(db, paid.orderToken))?.status).toBe("paid");
  });

  it("a refund cancels the links and flags the order (FR-SHOP-07)", async () => {
    const order = await paidOrder();
    const link = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    await applyPaymentEvent(db, "stripe", eventFor(order, "refunded", `evt_refund_${order.orderId}`), DELIVERY);
    const view = await getOrderByToken(db, order.orderToken);
    expect(view?.status).toBe("refunded");
    expect(view?.items[0]?.download?.usable).toBe(false);
    expect(await consumeDownload(db, link)).toEqual({ ok: false, reason: "cancelled" });
  });

  it("a dispute cancels the links, and a later dispute does not undo a refund", async () => {
    const order = await paidOrder();
    await applyPaymentEvent(db, "stripe", eventFor(order, "disputed", `evt_dispute_${order.orderId}`), DELIVERY);
    expect((await getOrderByToken(db, order.orderToken))?.status).toBe("disputed");

    const refunded = await paidOrder();
    await applyPaymentEvent(db, "stripe", eventFor(refunded, "refunded", `evt_r_${refunded.orderId}`), DELIVERY);
    await applyPaymentEvent(db, "stripe", eventFor(refunded, "disputed", `evt_d_${refunded.orderId}`), DELIVERY);
    expect((await getOrderByToken(db, refunded.orderToken))?.status).toBe("refunded");
  });

  it("serves a download, counts it down, and stops after the limit (FR-SHOP-09)", async () => {
    const order = await paidOrder();
    const token = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    for (let left = 4; left >= 0; left -= 1) {
      const result = await consumeDownload(db, token);
      expect(result).toMatchObject({ ok: true, key: "masters/a/island-reggae.m4a", downloadsLeft: left });
    }
    expect(await consumeDownload(db, token)).toEqual({ ok: false, reason: "used" });
    const result = await consumeDownload(db, "y".repeat(43));
    expect(result).toEqual({ ok: false, reason: "invalid" });
  });

  it("does not use a download when preparing its signed address fails", async () => {
    const order = await paidOrder();
    const token = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    await expect(
      consumeDownload(db, token, async () => {
        throw new Error("signing failed");
      }),
    ).rejects.toThrow("signing failed");
    expect((await getOrderByToken(db, order.orderToken))?.items[0]?.download?.downloadsLeft).toBe(5);
    expect(await consumeDownload(db, token, async () => false)).toEqual({ ok: false, reason: "unavailable" });
    expect((await getOrderByToken(db, order.orderToken))?.items[0]?.download?.downloadsLeft).toBe(5);
    expect(await consumeDownload(db, token)).toMatchObject({ ok: true, downloadsLeft: 4 });
  });

  it("names the file with the artist and the song", async () => {
    const order = await paidOrder({ format: "mp3" });
    const token = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    const result = await consumeDownload(db, token);
    expect(result).toMatchObject({ ok: true, filename: "Daddy Bailando - Island Reggae.mp3" });
  });

  it("never lets quick clicks use more downloads than the limit", async () => {
    const order = await paidOrder();
    const token = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    const results = await Promise.all(Array.from({ length: 9 }, () => consumeDownload(db, token)));
    expect(results.filter((result) => result.ok)).toHaveLength(5);
  });

  it("refuses an expired link and a song whose file is not ready", async () => {
    const order = await paidOrder();
    const token = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    await db.update(downloadTokens).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(downloadTokens.orderId, order.orderId));
    expect(await consumeDownload(db, token)).toEqual({ ok: false, reason: "expired" });

    const bare = await paidOrder({ song: bareSongId });
    const bareToken = (await getOrderByToken(db, bare.orderToken))?.items[0]?.download?.token ?? "";
    expect(await consumeDownload(db, bareToken)).toEqual({ ok: false, reason: "unavailable" });
    // Nothing was used up by the refused attempt.
    const view = await getOrderByToken(db, bare.orderToken);
    expect(view?.items[0]?.download?.downloadsLeft).toBe(5);
  });

  it("a new link replaces the old one (FR-SHOP-10)", async () => {
    const order = await paidOrder();
    const oldToken = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    await issueDownloadLinks(db, order.orderId, DELIVERY);
    const view = await getOrderByToken(db, order.orderToken);
    const newToken = view?.items[0]?.download?.token ?? "";
    expect(newToken).not.toBe("");
    expect(newToken).not.toBe(oldToken);
    expect(await consumeDownload(db, oldToken)).toEqual({ ok: false, reason: "cancelled" });
    expect(await consumeDownload(db, newToken)).toMatchObject({ ok: true });
  });

  it("admin can extend, cancel and refund (FR-SHOP-11)", async () => {
    const order = await paidOrder();
    const token = (await getOrderByToken(db, order.orderToken))?.items[0]?.download?.token ?? "";
    await consumeDownload(db, token);
    await db.update(downloadTokens).set({ expiresAt: new Date(Date.now() + 1000) }).where(eq(downloadTokens.orderId, order.orderId));
    expect(await extendDownloadLinks(db, order.orderId, { expiryDays: 14, limit: 8 })).toBe(1);
    const extended = (await getOrderByToken(db, order.orderToken))?.items[0]?.download;
    expect(extended?.downloadsLeft).toBe(8);
    expect(((extended?.expiresAt.getTime() ?? 0) - Date.now()) / 86_400_000).toBeGreaterThan(13.9);

    await cancelDownloadLinks(db, order.orderId);
    expect(await consumeDownload(db, token)).toEqual({ ok: false, reason: "cancelled" });
    expect((await getOrderByToken(db, order.orderToken))?.status).toBe("paid");

    expect(await markRefunded(db, order.orderId)).toBe(true);
    expect((await getOrderByToken(db, order.orderToken))?.status).toBe("refunded");
    expect(await markRefunded(db, "00000000-0000-4000-8000-000000000000")).toBe(false);
  });

  it("purges abandoned created orders older than three days", async () => {
    const pending = await createPendingOrder(db, {
      provider: "stripe",
      email: "abandoned@example.com",
      locale: "en",
      accountId: null,
      items: [{ songId, format: "m4a", priceCents: 199 }],
      amountCents: 199,
      vatCents: 32,
    });
    await db
      .update(orders)
      .set({ createdAt: new Date(Date.now() - 4 * 86_400_000) })
      .where(eq(orders.id, pending.orderId));
    const paid = await paidOrder();
    expect(await purgeAbandonedOrders(db, 3)).toBeGreaterThanOrEqual(1);
    expect(await getOrderById(db, pending.orderId)).toBeNull();
    expect(await getOrderById(db, paid.orderId)).not.toBeNull();
  });

  it("lists orders for admin with search and status filters, newest first (FR-SHOP-13)", async () => {
    const order = await paidOrder({ email: "Searchable.Person@Example.com" });
    const byEmail = await listOrdersAdmin(db, { q: "searchable.person" });
    expect(byEmail).toHaveLength(1);
    expect(byEmail[0]).toMatchObject({ id: order.orderId, status: "paid", provider: "stripe", amountCents: 149, vatCents: 24 });
    expect(byEmail[0]?.songs).toEqual(["Island Reggae (m4a)"]);
    expect((await listOrdersAdmin(db, { q: order.captureId })).map((row) => row.id)).toEqual([order.orderId]);
    const refunded = await listOrdersAdmin(db, { status: "refunded" });
    expect(refunded.every((row) => row.status === "refunded")).toBe(true);
    const all = await listOrdersAdmin(db, {});
    const times = all.map((row) => row.createdAt.getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    // Percent signs in a search are literal, not wildcards.
    expect(await listOrdersAdmin(db, { q: "%" })).toHaveLength(0);
  });
});
