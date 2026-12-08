import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getOrderById, getOrderByToken } from "@/lib/data/orders";
import type { Db } from "@/lib/db/client";
import { accounts, collectionSongs, collections, downloadTokens, orders, songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import {
  WebhookSignatureError,
  type CaptureResult,
  type CreateOrderInput,
  type PaymentEvent,
  type PaymentProvider,
} from "@/lib/payments/types";
import { confirmPayment, deliveryFrom, handleWebhook, refundOrder, startCheckout, type ShopSettings } from "./service";

const SETTINGS: ShopSettings = { siteUrl: "https://example.com", pricesIncludeVat: true, vatRatePercent: 19 };
const DELIVERY = deliveryFrom({ downloadExpiryDays: 7, downloadLimit: 5 });

let sequence = 0;

/** A provider that records what it was asked and answers from the test. */
function fakeProvider(overrides: Partial<PaymentProvider> = {}) {
  const created: CreateOrderInput[] = [];
  const provider: PaymentProvider = {
    name: "stripe",
    configured: () => true,
    async createOrder(input) {
      created.push(input);
      sequence += 1;
      return { providerOrderId: `cs_${sequence}`, redirectUrl: `https://pay.example/${sequence}` };
    },
    async captureOrder(): Promise<CaptureResult> {
      return { status: "pending" };
    },
    async verifyWebhook() {
      return null;
    },
    async refund() {
      return { refundId: "re_1" };
    },
    ...overrides,
  };
  return { provider, created };
}

describe("checkout, confirmation, webhooks and refunds (FR-SHOP-03 to 07, FR-SHOP-17)", () => {
  let db: Db;
  let songId: string;
  let upcomingId: string;
  let draftId: string;
  let noMasterId: string;
  let secondSongId: string;
  let albumTrackId: string;
  let secondAlbumTrackId: string;
  let mixedAlbumTrackIds: string[];
  let missingMasterAlbumSlug: string;
  let accountId: string;

  beforeAll(async () => {
    db = await createTestDb();
    const [account] = await db.insert(accounts).values({ email: "buyer@example.com" }).returning({ id: accounts.id });
    accountId = account?.id ?? "";
    const base = { rightsHolder: "Daddy Bailando", lengthSeconds: 200, style: "Reggae" };
    const inserted = await db
      .insert(songs)
      .values([
        { ...base, slug: "island-reggae", catalogueId: "DB-001", title: "Island Reggae", status: "published", priceCents: 149, formats: ["m4a", "mp3"], masterKeys: { m4a: "masters/a.m4a", mp3: "masters/a.mp3" } },
        { ...base, slug: "next-summer", catalogueId: "DB-002", title: "Next Summer", status: "published", releaseAt: new Date(Date.now() + 30 * 86_400_000), masterKeys: { m4a: "masters/b.m4a" } },
        { ...base, slug: "secret", catalogueId: "DB-003", title: "Secret", status: "draft", masterKeys: { m4a: "masters/c.m4a" } },
        { ...base, slug: "no-master", catalogueId: "DB-004", title: "No Master", status: "published", masterKeys: { m4a: "masters/d.m4a" }, formats: ["m4a", "wav"] },
        { ...base, slug: "summer-dance", catalogueId: "DB-005", title: "Summer Dance", status: "published", priceCents: 299, masterKeys: { m4a: "masters/e.m4a" } },
      ])
      .returning({ id: songs.id, slug: songs.slug });
    const id = (slug: string) => inserted.find((row) => row.slug === slug)?.id ?? "";
    songId = id("island-reggae");
    upcomingId = id("next-summer");
    draftId = id("secret");
    noMasterId = id("no-master");
    secondSongId = id("summer-dance");
    const [albumTrack] = await db
      .insert(songs)
      .values({
        ...base,
        slug: "album-track",
        catalogueId: "DB-006",
        title: "Album Track",
        status: "published",
        masterKeys: { m4a: "masters/f.m4a" },
      })
      .returning({ id: songs.id });
    albumTrackId = albumTrack?.id ?? "";
    const [secondAlbumTrack] = await db
      .insert(songs)
      .values({
        ...base,
        slug: "second-album-track",
        catalogueId: "DB-007",
        title: "Second Album Track",
        status: "published",
        masterKeys: { m4a: "masters/g.m4a" },
      })
      .returning({ id: songs.id });
    secondAlbumTrackId = secondAlbumTrack?.id ?? "";
    const [album] = await db.insert(collections).values({ slug: "test-album", title: "Test Album" }).returning({ id: collections.id });
    await db.insert(collectionSongs).values([
      { collectionId: album?.id ?? "", songId: albumTrackId },
      { collectionId: album?.id ?? "", songId: secondAlbumTrackId, position: 1 },
    ]);
    const mixedTracks = await db
      .insert(songs)
      .values([
        {
          ...base,
          slug: "mixed-wav-track",
          catalogueId: "DB-008",
          title: "Mixed WAV Track",
          status: "published",
          formats: ["wav", "m4a", "mp3"],
          masterKeys: { wav: "masters/wav.wav", m4a: "masters/wav.m4a", mp3: "masters/wav.mp3" },
        },
        {
          ...base,
          slug: "mixed-m4a-track",
          catalogueId: "DB-009",
          title: "Mixed M4A Track",
          status: "published",
          formats: ["m4a", "mp3"],
          masterKeys: { m4a: "masters/m4a.m4a", mp3: "masters/m4a.mp3" },
        },
        {
          ...base,
          slug: "mixed-mp3-track",
          catalogueId: "DB-010",
          title: "Mixed MP3 Track",
          status: "published",
          formats: ["mp3"],
          masterKeys: { mp3: "masters/mp3.mp3" },
        },
      ])
      .returning({ id: songs.id });
    mixedAlbumTrackIds = mixedTracks.map((track) => track.id);
    const [mixedAlbum] = await db.insert(collections).values({ slug: "mixed-format-album", title: "Mixed Format Album" }).returning({ id: collections.id });
    await db.insert(collectionSongs).values(
      mixedTracks.map((track, index) => ({ collectionId: mixedAlbum?.id ?? "", songId: track.id, position: index })),
    );
    const [missingMasterTrack] = await db
      .insert(songs)
      .values({
        ...base,
        slug: "album-missing-master",
        catalogueId: "DB-011",
        title: "Album Missing Master",
        status: "published",
        formats: ["wav", "m4a", "mp3"],
        masterKeys: {},
      })
      .returning({ id: songs.id });
    const [missingMasterAlbum] = await db
      .insert(collections)
      .values({ slug: "missing-master-album", title: "Missing Master Album" })
      .returning({ id: collections.id });
    missingMasterAlbumSlug = "missing-master-album";
    await db.insert(collectionSongs).values({ collectionId: missingMasterAlbum?.id ?? "", songId: missingMasterTrack?.id ?? "" });
  }, 60_000);

  const request = (overrides: Partial<{ items: Array<{ songId: string; format: string }>; email: string; locale: string }> = {}) => ({
    kind: "songs" as const,
    accountId,
    items: [{ songId, format: "m4a" }],
    email: "Buyer@Example.com",
    locale: "de",
    ...overrides,
  });

  it("charges the fixed single price and sends the visitor to the payment page", async () => {
    const { provider, created } = fakeProvider();
    const result = await startCheckout(db, request(), provider, SETTINGS);
    expect(result).toMatchObject({ ok: true, url: expect.stringMatching(/^https:\/\/pay\.example\/\d+$/) });
    if (!result.ok) return;

    const order = await getOrderById(db, result.orderId);
    expect(order).toMatchObject({ status: "created", amountCents: 129, vatCents: 21, email: "buyer@example.com", locale: "de" });
    expect(order?.items).toMatchObject([{ songId, format: "m4a", priceCents: 129 }]);
    expect(order?.providerOrderId).toMatch(/^cs_\d+$/);
    expect(created[0]).toMatchObject({ totalCents: 129, currency: "EUR", locale: "de", orderRef: result.orderId });
    expect(created[0]?.lines).toEqual([{ title: "Island Reggae", format: "m4a", amountCents: 129 }]);
    // The visitor comes back to the private order page, or to the song page when cancelling (FR-SHOP-17).
    expect(created[0]?.successUrl).toBe(`https://example.com/de/orders/${order?.token}`);
    expect(created[0]?.cancelUrl).toBe("https://example.com/de/songs/island-reggae?checkout=cancelled");
  });

  it("keeps the fixed single price exact when site VAT settings exclude VAT", async () => {
    const { provider, created } = fakeProvider();
    await startCheckout(db, request({ locale: "en" }), provider, { ...SETTINGS, pricesIncludeVat: false });
    expect(created[0]?.totalCents).toBe(129);
    expect(created[0]?.cancelUrl).toBe("https://example.com/songs/island-reggae?checkout=cancelled");
  });

  it("checks out several singles once at the fixed price per song", async () => {
    const { provider, created } = fakeProvider();
    const result = await startCheckout(
      db,
      request({ items: [{ songId, format: "m4a" }, { songId: secondSongId, format: "m4a" }] }),
      provider,
      SETTINGS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const order = await getOrderById(db, result.orderId);
    expect(order).toMatchObject({ amountCents: 258, vatCents: 42 });
    expect(order?.items.map((item) => [item.title, item.priceCents])).toEqual([
      ["Island Reggae", 129],
      ["Summer Dance", 129],
    ]);
    expect(created[0]?.lines).toEqual([
      { title: "Island Reggae", format: "m4a", amountCents: 129 },
      { title: "Summer Dance", format: "m4a", amountCents: 129 },
    ]);
    expect(created[0]?.totalCents).toBe(258);
  });

  it("charges EUR 1.29 for a published album track bought on its own", async () => {
    const { provider, created } = fakeProvider();
    const result = await startCheckout(
      db,
      request({ items: [{ songId: albumTrackId, format: "m4a" }] }),
      provider,
      SETTINGS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const order = await getOrderById(db, result.orderId);
    expect(order).toMatchObject({ amountCents: 129, vatCents: 21 });
    expect(order?.items.map((item) => [item.songId, item.priceCents])).toEqual([[albumTrackId, 129]]);
    expect(created[0]?.totalCents).toBe(129);
    expect(created[0]?.lines).toEqual([{ title: "Album Track", format: "m4a", amountCents: 129 }]);
  });

  it("charges EUR 1.29 each when a cart mixes a single and an album track", async () => {
    const { provider, created } = fakeProvider();
    const result = await startCheckout(
      db,
      request({ items: [{ songId, format: "m4a" }, { songId: albumTrackId, format: "m4a" }] }),
      provider,
      SETTINGS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const order = await getOrderById(db, result.orderId);
    expect(order).toMatchObject({ amountCents: 258, vatCents: 42 });
    expect(created[0]?.totalCents).toBe(258);
  });

  it("records all album tracks with one EUR 9.90 payment", async () => {
    const { provider, created } = fakeProvider();
    const result = await startCheckout(
      db,
      { accountId, kind: "album", albumSlug: "test-album", email: "Buyer@Example.com", locale: "en" },
      provider,
      SETTINGS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const order = await getOrderById(db, result.orderId);
    expect(order).toMatchObject({
      amountCents: 990,
      album: { slug: "test-album", title: "Test Album" },
      items: [{ songId: albumTrackId }, { songId: secondAlbumTrackId }],
    });
    expect(created).toHaveLength(1);
    expect(created[0]?.totalCents).toBe(990);
    expect(created[0]?.lines).toEqual([{ title: "Test Album", format: "album download", amountCents: 990 }]);
    const albumPayment: PaymentEvent = {
      eventId: "evt_album_paid",
      rawType: "checkout.session.completed",
      type: "paid",
      providerOrderId: order?.providerOrderId ?? null,
      captureId: "pi_album_paid",
      orderRef: result.orderId,
      amountCents: 990,
    };
    const webhookProvider = fakeProvider({ verifyWebhook: async () => albumPayment }).provider;
    expect(await handleWebhook(db, webhookProvider, "{}", new Headers(), DELIVERY)).toEqual({
      status: 200,
      paidOrderId: result.orderId,
    });
    expect(await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, result.orderId))).toHaveLength(2);
  });

  it("selects the best master per track and delivers every mixed-format album track", async () => {
    const { provider, created } = fakeProvider();
    const result = await startCheckout(
      db,
      { accountId, kind: "album", albumSlug: "mixed-format-album", email: "Buyer@Example.com", locale: "en" },
      provider,
      SETTINGS,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const order = await getOrderById(db, result.orderId);
    expect(order?.items.map((item) => [item.songId, item.format])).toEqual([
      [mixedAlbumTrackIds[0], "wav"],
      [mixedAlbumTrackIds[1], "m4a"],
      [mixedAlbumTrackIds[2], "mp3"],
    ]);
    expect(created[0]).toMatchObject({
      totalCents: 990,
      currency: "EUR",
      lines: [{ title: "Mixed Format Album", format: "album download", amountCents: 990 }],
    });

    const albumPayment: PaymentEvent = {
      eventId: "evt_mixed_album_paid",
      rawType: "checkout.session.completed",
      type: "paid",
      providerOrderId: order?.providerOrderId ?? null,
      captureId: "pi_mixed_album_paid",
      orderRef: result.orderId,
      amountCents: 990,
    };
    const webhookProvider = fakeProvider({ verifyWebhook: async () => albumPayment }).provider;
    expect(await handleWebhook(db, webhookProvider, "{}", new Headers(), DELIVERY)).toMatchObject({
      status: 200,
      paidOrderId: result.orderId,
    });
    const tokens = await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, result.orderId));
    expect(tokens).toHaveLength(3);
    expect(tokens).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ songId: mixedAlbumTrackIds[0], format: "wav" }),
        expect.objectContaining({ songId: mixedAlbumTrackIds[1], format: "m4a" }),
        expect.objectContaining({ songId: mixedAlbumTrackIds[2], format: "mp3" }),
      ]),
    );
  });

  it("refuses an album when any track has no available download master", async () => {
    const before = (await db.select().from(orders)).length;
    const { provider, created } = fakeProvider();
    expect(
      await startCheckout(
        db,
        { accountId, kind: "album", albumSlug: missingMasterAlbumSlug, email: "Buyer@Example.com", locale: "en" },
        provider,
        SETTINGS,
      ),
    ).toEqual({ ok: false, reason: "not_for_sale" });
    expect(created).toHaveLength(0);
    expect((await db.select().from(orders)).length).toBe(before);
  });

  it("rejects the whole multi-song purchase if any selected song is unavailable", async () => {
    const before = (await db.select().from(orders)).length;
    const { provider, created } = fakeProvider();
    expect(
      await startCheckout(
        db,
        request({ items: [{ songId, format: "m4a" }, { songId: noMasterId, format: "wav" }] }),
        provider,
        SETTINGS,
      ),
    ).toEqual({ ok: false, reason: "not_for_sale" });
    expect(created).toHaveLength(0);
    expect((await db.select().from(orders)).length).toBe(before);
  });

  it("refuses songs that cannot be bought: unknown, unpublished, upcoming, format not offered or file not ready", async () => {
    const { provider } = fakeProvider();
    expect(await startCheckout(db, request({ items: [{ songId: "sample-1", format: "m4a" }] }), provider, SETTINGS)).toEqual({ ok: false, reason: "not_found" });
    expect(await startCheckout(db, request({ items: [{ songId: "00000000-0000-4000-8000-000000000000", format: "m4a" }] }), provider, SETTINGS)).toEqual({ ok: false, reason: "not_found" });
    expect(await startCheckout(db, request({ items: [{ songId: draftId, format: "m4a" }] }), provider, SETTINGS)).toEqual({ ok: false, reason: "not_found" });
    expect(await startCheckout(db, request({ items: [{ songId: upcomingId, format: "m4a" }] }), provider, SETTINGS)).toEqual({ ok: false, reason: "not_found" });
    expect(await startCheckout(db, request({ items: [{ songId, format: "wav" }] }), provider, SETTINGS)).toEqual({ ok: false, reason: "not_for_sale" });
    expect(await startCheckout(db, request({ items: [{ songId: noMasterId, format: "wav" }] }), provider, SETTINGS)).toEqual({ ok: false, reason: "not_for_sale" });
  });

  it("leaves no order behind when the provider cannot create one (FR-SHOP-17)", async () => {
    const before = (await db.select().from(orders)).length;
    const { provider } = fakeProvider({
      async createOrder() {
        throw new Error("boom");
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await startCheckout(db, request(), provider, SETTINGS)).toEqual({ ok: false, reason: "failed" });
    expect((await db.select().from(orders)).length).toBe(before);
  });

  async function waitingOrder(provider: PaymentProvider) {
    const result = await startCheckout(db, request(), provider, SETTINGS);
    if (!result.ok) throw new Error("expected checkout to start");
    const order = await getOrderById(db, result.orderId);
    if (!order) throw new Error("expected an order");
    return order;
  }

  it("confirms a payment when the visitor returns and creates the links once", async () => {
    const { provider } = fakeProvider({
      async captureOrder() {
        return { status: "paid", captureId: "pi_confirm", amountCents: 129 };
      },
    });
    const order = await waitingOrder(provider);
    expect(await confirmPayment(db, order, provider, DELIVERY)).toEqual({ status: "paid", newlyPaid: true });
    const refreshed = await getOrderById(db, order.id);
    expect(await confirmPayment(db, refreshed ?? order, provider, DELIVERY)).toEqual({ status: "paid", newlyPaid: false });
    expect(await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, order.id))).toHaveLength(1);
  });

  it("keeps waiting while the payment is pending and marks an expired one failed", async () => {
    const pending = fakeProvider();
    const waiting = await waitingOrder(pending.provider);
    expect(await confirmPayment(db, waiting, pending.provider, DELIVERY)).toEqual({ status: "created", newlyPaid: false });

    const expired = fakeProvider({
      async captureOrder() {
        return { status: "failed" };
      },
    });
    const order = await waitingOrder(expired.provider);
    expect(await confirmPayment(db, order, expired.provider, DELIVERY)).toEqual({ status: "failed", newlyPaid: false });
  });

  it("does not deliver when the confirmed amount differs from the order", async () => {
    const { provider } = fakeProvider({
      async captureOrder() {
        return { status: "paid", captureId: "pi_wrong", amountCents: 1 };
      },
    });
    const order = await waitingOrder(provider);
    expect(await confirmPayment(db, order, provider, DELIVERY)).toEqual({ status: "created", newlyPaid: false });
  });

  it("a provider error while confirming leaves the order waiting", async () => {
    const { provider } = fakeProvider({
      async captureOrder() {
        throw new Error("network");
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const order = await waitingOrder(provider);
    expect(await confirmPayment(db, order, provider, DELIVERY)).toEqual({ status: "created", newlyPaid: false });
  });

  const paidEvent = (order: { id: string; providerOrderId: string }, eventId: string): PaymentEvent => ({
    eventId,
    rawType: "checkout.session.completed",
    type: "paid",
    providerOrderId: order.providerOrderId,
    captureId: `pi_${eventId}`,
    orderRef: order.id,
    amountCents: 129,
  });

  it("refuses a webhook with a wrong signature and ignores events it does not act on (FR-SHOP-06)", async () => {
    const bad = fakeProvider({
      async verifyWebhook() {
        throw new WebhookSignatureError();
      },
    });
    expect(await handleWebhook(db, bad.provider, "{}", new Headers(), DELIVERY)).toEqual({ status: 400 });
    const ignoring = fakeProvider();
    expect(await handleWebhook(db, ignoring.provider, "{}", new Headers(), DELIVERY)).toEqual({ status: 200, paidOrderId: null });
  });

  it("an approved PayPal webhook captures and marks the order paid (FR-SHOP-05)", async () => {
    const waiting = await waitingOrder(fakeProvider().provider);
    const capture = vi.fn(async () => ({ status: "paid" as const, captureId: "CAP_APPROVED", amountCents: 129 }));
    const { provider } = fakeProvider({
      captureOrder: capture,
      verifyWebhook: async () => ({
        eventId: "evt_approved_1",
        rawType: "CHECKOUT.ORDER.APPROVED",
        type: "approved",
        providerOrderId: waiting.providerOrderId,
        captureId: null,
        orderRef: waiting.id,
        amountCents: null,
      }),
    });
    expect(await handleWebhook(db, provider, "{}", new Headers(), DELIVERY)).toEqual({
      status: 200,
      paidOrderId: waiting.id,
    });
    expect(capture).toHaveBeenCalledWith(waiting.providerOrderId);
    expect((await getOrderByToken(db, waiting.token))?.status).toBe("paid");
  });

  it("a paid webhook makes the order paid once and a repeat does nothing (FR-SHOP-06)", async () => {
    const waiting = await waitingOrder(fakeProvider().provider);
    const event = paidEvent(waiting, "evt_hook_1");
    const { provider } = fakeProvider({ verifyWebhook: async () => event });
    const first = await handleWebhook(db, provider, "{}", new Headers(), DELIVERY);
    const second = await handleWebhook(db, provider, "{}", new Headers(), DELIVERY);
    expect(first).toEqual({ status: 200, paidOrderId: waiting.id });
    expect(second).toEqual({ status: 200, paidOrderId: null });
    expect((await getOrderByToken(db, waiting.token))?.status).toBe("paid");
    expect(await db.select().from(downloadTokens).where(eq(downloadTokens.orderId, waiting.id))).toHaveLength(1);
  });

  it("answers 500 when the event cannot be applied, so the provider tries again", async () => {
    const { provider } = fakeProvider({
      verifyWebhook: async () => paidEvent({ id: "not-a-uuid", providerOrderId: "cs_none" }, "evt_hook_err"),
    });
    const failing = new Proxy(db, {
      get(target, property, receiver) {
        if (property === "transaction") return () => Promise.reject(new Error("database down"));
        return Reflect.get(target, property, receiver) as unknown;
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await handleWebhook(failing, provider, "{}", new Headers(), DELIVERY)).toEqual({ status: 500 });
  });

  it("refunds through the provider, then flags the order and cancels the links (FR-SHOP-11)", async () => {
    const refund = vi.fn(async () => ({ refundId: "re_9" }));
    const { provider } = fakeProvider({
      captureOrder: async () => ({ status: "paid", captureId: "pi_refund", amountCents: 129 }),
      refund,
    });
    const waiting = await waitingOrder(provider);
    await confirmPayment(db, waiting, provider, DELIVERY);
    const paid = await getOrderById(db, waiting.id);
    if (!paid) throw new Error("expected an order");

    expect(await refundOrder(db, paid, provider)).toEqual({ ok: true });
    expect(refund).toHaveBeenCalledWith("pi_refund");
    const after = await getOrderById(db, waiting.id);
    expect(after?.status).toBe("refunded");
    expect(after?.items[0]?.download?.usable).toBe(false);
    // A second refund is refused: the order is no longer paid.
    expect(await refundOrder(db, after ?? paid, provider)).toEqual({ ok: false, reason: "not_paid" });
  });

  it("keeps the order paid when the provider refuses the refund", async () => {
    const { provider } = fakeProvider({
      captureOrder: async () => ({ status: "paid", captureId: "pi_norefund", amountCents: 129 }),
      refund: async () => {
        throw new Error("declined");
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const waiting = await waitingOrder(provider);
    await confirmPayment(db, waiting, provider, DELIVERY);
    const paid = await getOrderById(db, waiting.id);
    if (!paid) throw new Error("expected an order");
    expect(await refundOrder(db, paid, provider)).toEqual({ ok: false, reason: "failed" });
    expect((await getOrderById(db, waiting.id))?.status).toBe("paid");
  });
});
