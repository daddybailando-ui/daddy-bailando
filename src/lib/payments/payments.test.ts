import Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { computeTotals, orderNumber } from "@/lib/shop/pricing";
import { deriveToken, hashToken, looksLikeToken } from "@/lib/shop/tokens";
import { createPayPalProvider } from "./paypal";
import { createStripeProvider } from "./stripe";
import { WebhookSignatureError, type CreateOrderInput } from "./types";

const input: CreateOrderInput = {
  orderRef: "11111111-1111-4111-8111-111111111111",
  email: "buyer@example.com",
  locale: "de",
  lines: [{ title: "Island Reggae", format: "m4a", amountCents: 149 }],
  totalCents: 149,
  currency: "EUR",
  successUrl: "https://example.com/orders/abc",
  cancelUrl: "https://example.com/songs/island-reggae?checkout=cancelled",
};

describe("prices, VAT and tokens", () => {
  it("takes the VAT out of a price that includes it (FR-SHOP-02, FR-SHOP-12)", () => {
    expect(computeTotals(149, 19, true)).toEqual({ netCents: 125, vatCents: 24, totalCents: 149 });
    expect(computeTotals(0, 19, true)).toEqual({ netCents: 0, vatCents: 0, totalCents: 0 });
  });

  it("adds VAT on top when prices exclude it", () => {
    expect(computeTotals(149, 19, false)).toEqual({ netCents: 149, vatCents: 28, totalCents: 177 });
    expect(computeTotals(149, 0, false)).toEqual({ netCents: 149, vatCents: 0, totalCents: 149 });
  });

  it("builds an order number from the date and the id", () => {
    expect(orderNumber("a1b2c3d4-0000-4000-8000-000000000000", new Date("2026-11-04T10:00:00Z"))).toBe("DB-20261104-A1B2C3");
  });

  it("derives the same private token for the same row and a different one otherwise", () => {
    const key = "test-secret";
    const a = deriveToken("order", "row-1", key);
    expect(a).toBe(deriveToken("order", "row-1", key));
    expect(a).not.toBe(deriveToken("download", "row-1", key));
    expect(a).not.toBe(deriveToken("order", "row-2", key));
    expect(a).not.toBe(deriveToken("order", "row-1", "other-secret"));
    expect(looksLikeToken(a)).toBe(true);
    expect(looksLikeToken("short")).toBe(false);
    expect(hashToken(a)).toHaveLength(64);
    expect(hashToken(a)).not.toBe(a);
  });
});

describe("Stripe provider (FR-SHOP-14)", () => {
  const secret = "whsec_test_secret";
  const client = new Stripe("sk_test_dummy");
  const provider = createStripeProvider({ secretKey: "sk_test_dummy", webhookSecret: secret, client });

  function signed(event: object) {
    const payload = JSON.stringify(event);
    const headers = new Headers({ "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret }) });
    return { payload, headers };
  }

  it("reports whether keys are set", () => {
    expect(provider.configured()).toBe(true);
    expect(createStripeProvider({ secretKey: undefined, webhookSecret: undefined }).configured()).toBe(false);
  });

  it("creates a Checkout Session with the server price and the order reference", async () => {
    const create = vi.spyOn(client.checkout.sessions, "create").mockResolvedValue({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" } as never);
    const result = await provider.createOrder(input);
    expect(result).toEqual({ providerOrderId: "cs_test_1", redirectUrl: "https://checkout.stripe.com/c/pay/cs_test_1" });
    const params = create.mock.calls[0]?.[0];
    expect(params).toMatchObject({
      mode: "payment",
      client_reference_id: input.orderRef,
      customer_email: "buyer@example.com",
      locale: "de",
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });
    expect(params?.line_items?.[0]).toMatchObject({ quantity: 1, price_data: { currency: "eur", unit_amount: 149 } });
    create.mockRestore();
  });

  it("confirms a paid session and reports one that is still open or has expired", async () => {
    const retrieve = vi.spyOn(client.checkout.sessions, "retrieve");
    retrieve.mockResolvedValueOnce({ payment_status: "paid", payment_intent: "pi_1", amount_total: 149, status: "complete" } as never);
    expect(await provider.captureOrder("cs_1")).toEqual({ status: "paid", captureId: "pi_1", amountCents: 149 });
    retrieve.mockResolvedValueOnce({ payment_status: "unpaid", payment_intent: null, status: "open" } as never);
    expect(await provider.captureOrder("cs_1")).toEqual({ status: "pending" });
    retrieve.mockResolvedValueOnce({ payment_status: "unpaid", payment_intent: null, status: "expired" } as never);
    expect(await provider.captureOrder("cs_1")).toEqual({ status: "failed" });
    retrieve.mockRestore();
  });

  it("verifies a paid checkout event (FR-SHOP-06)", async () => {
    const { payload, headers } = signed({
      id: "evt_1",
      object: "event",
      type: "checkout.session.completed",
      data: { object: { id: "cs_1", payment_status: "paid", payment_intent: "pi_1", client_reference_id: input.orderRef, amount_total: 149 } },
    });
    expect(await provider.verifyWebhook(payload, headers)).toEqual({
      eventId: "evt_1",
      rawType: "checkout.session.completed",
      type: "paid",
      providerOrderId: "cs_1",
      captureId: "pi_1",
      orderRef: input.orderRef,
      amountCents: 149,
    });
  });

  it("waits for the success event when a delayed payment method has not paid yet", async () => {
    const { payload, headers } = signed({
      id: "evt_2",
      object: "event",
      type: "checkout.session.completed",
      data: { object: { id: "cs_2", payment_status: "unpaid", payment_intent: "pi_2" } },
    });
    expect(await provider.verifyWebhook(payload, headers)).toBeNull();
  });

  it("maps failed, expired, refunded and disputed events", async () => {
    const run = async (type: string, object: object) => {
      const { payload, headers } = signed({ id: `evt_${type}`, object: "event", type, data: { object } });
      return provider.verifyWebhook(payload, headers);
    };
    expect(await run("checkout.session.async_payment_failed", { id: "cs_3", client_reference_id: "x" })).toMatchObject({ type: "failed", providerOrderId: "cs_3" });
    expect(await run("checkout.session.expired", { id: "cs_4" })).toMatchObject({ type: "failed", providerOrderId: "cs_4" });
    expect(await run("charge.refunded", { id: "ch_1", payment_intent: "pi_5", amount_refunded: 149 })).toMatchObject({ type: "refunded", captureId: "pi_5", amountCents: 149 });
    expect(await run("charge.dispute.created", { id: "dp_1", payment_intent: "pi_6" })).toMatchObject({ type: "disputed", captureId: "pi_6" });
    expect(await run("customer.created", { id: "cus_1" })).toBeNull();
  });

  it("rejects a wrong or missing signature (FR-SHOP-06)", async () => {
    const payload = JSON.stringify({ id: "evt_x", object: "event", type: "charge.refunded", data: { object: {} } });
    await expect(provider.verifyWebhook(payload, new Headers({ "stripe-signature": "t=1,v1=bad" }))).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(provider.verifyWebhook(payload, new Headers())).rejects.toBeInstanceOf(WebhookSignatureError);
    const forged = Stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_someone_else" });
    await expect(provider.verifyWebhook(payload, new Headers({ "stripe-signature": forged }))).rejects.toBeInstanceOf(WebhookSignatureError);
  });

  it("refunds a payment, all of it or a part", async () => {
    const refund = vi.spyOn(client.refunds, "create").mockResolvedValue({ id: "re_1" } as never);
    expect(await provider.refund("pi_1")).toEqual({ refundId: "re_1" });
    expect(refund.mock.calls[0]?.[0]).toEqual({ payment_intent: "pi_1" });
    await provider.refund("pi_1", 50);
    expect(refund.mock.calls[1]?.[0]).toEqual({ payment_intent: "pi_1", amount: 50 });
    refund.mockRestore();
  });
});

type Reply = { status?: number; body: unknown };

function paypalWith(routes: Record<string, Reply[]>) {
  const calls: Array<{ method: string; path: string; body: unknown; headers: Record<string, string> }> = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const key = `${init?.method ?? "GET"} ${path}`;
    calls.push({
      method: init?.method ?? "GET",
      path,
      body: typeof init?.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : init?.body,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    if (path === "/v1/oauth2/token") return Response.json({ access_token: "token", expires_in: 3600 });
    const reply = routes[key]?.shift();
    if (!reply) throw new Error(`Unexpected call ${key}`);
    return Response.json(reply.body, { status: reply.status ?? 200 });
  });
  const provider = createPayPalProvider({
    clientId: "id",
    clientSecret: "secret",
    webhookId: "WH-1",
    env: "sandbox",
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  return { provider, calls };
}

describe("PayPal provider (FR-SHOP-14)", () => {
  it("reports whether keys are set", () => {
    expect(paypalWith({}).provider.configured()).toBe(true);
    expect(createPayPalProvider({ clientId: undefined, clientSecret: undefined, webhookId: undefined, env: undefined }).configured()).toBe(false);
  });

  it("creates an order with the server price and returns the approval address (FR-SHOP-03)", async () => {
    const { provider, calls } = paypalWith({
      "POST /v2/checkout/orders": [
        { body: { id: "PP-1", status: "PAYER_ACTION_REQUIRED", links: [{ rel: "self", href: "https://x/self" }, { rel: "payer-action", href: "https://www.sandbox.paypal.com/checkoutnow?token=PP-1" }] } },
      ],
    });
    const result = await provider.createOrder(input);
    expect(result).toEqual({ providerOrderId: "PP-1", redirectUrl: "https://www.sandbox.paypal.com/checkoutnow?token=PP-1" });
    const body = calls.find((call) => call.path === "/v2/checkout/orders")?.body as {
      intent: string;
      purchase_units: Array<{ custom_id: string; amount: { currency_code: string; value: string } }>;
    };
    expect(body.intent).toBe("CAPTURE");
    expect(body.purchase_units[0]?.amount).toEqual({ currency_code: "EUR", value: "1.49" });
    expect(body.purchase_units[0]?.custom_id).toBe(input.orderRef);
    const source = calls.find((call) => call.path === "/v2/checkout/orders")?.body as {
      payment_source?: { paypal?: { email_address?: string; experience_context?: { user_action?: string } } };
    };
    expect(source.payment_source?.paypal?.email_address).toBeUndefined();
    expect(source.payment_source?.paypal?.experience_context?.user_action).toBe("PAY_NOW");
  });

  it("captures an approved order and reports it paid only when the capture is complete (FR-SHOP-05)", async () => {
    const { provider } = paypalWith({
      "GET /v2/checkout/orders/PP-1": [{ body: { id: "PP-1", status: "APPROVED" } }],
      "POST /v2/checkout/orders/PP-1/capture": [
        { body: { id: "PP-1", status: "COMPLETED", purchase_units: [{ payments: { captures: [{ id: "CAP-1", status: "COMPLETED", amount: { value: "1.49" } }] } }] } },
      ],
    });
    expect(await provider.captureOrder("PP-1")).toEqual({ status: "paid", captureId: "CAP-1", amountCents: 149 });
  });

  it("does not report a pending capture or an order that was not approved as paid", async () => {
    const pendingCapture = paypalWith({
      "GET /v2/checkout/orders/PP-2": [{ body: { id: "PP-2", status: "APPROVED" } }],
      "POST /v2/checkout/orders/PP-2/capture": [
        { body: { id: "PP-2", status: "COMPLETED", purchase_units: [{ payments: { captures: [{ id: "CAP-2", status: "PENDING" }] } }] } },
      ],
    });
    expect(await pendingCapture.provider.captureOrder("PP-2")).toEqual({ status: "pending" });
    const notApproved = paypalWith({ "GET /v2/checkout/orders/PP-3": [{ body: { id: "PP-3", status: "CREATED" } }] });
    expect(await notApproved.provider.captureOrder("PP-3")).toEqual({ status: "pending" });
    const voided = paypalWith({ "GET /v2/checkout/orders/PP-4": [{ body: { id: "PP-4", status: "VOIDED" } }] });
    expect(await voided.provider.captureOrder("PP-4")).toEqual({ status: "failed" });
  });

  it("finds the capture when someone else captured first", async () => {
    const { provider } = paypalWith({
      "GET /v2/checkout/orders/PP-5": [
        { body: { id: "PP-5", status: "APPROVED" } },
        { body: { id: "PP-5", status: "COMPLETED", purchase_units: [{ payments: { captures: [{ id: "CAP-5", status: "COMPLETED", amount: { value: "1.49" } }] } }] } },
      ],
      "POST /v2/checkout/orders/PP-5/capture": [{ status: 422, body: { name: "UNPROCESSABLE_ENTITY", details: [{ issue: "ORDER_ALREADY_CAPTURED" }] } }],
    });
    expect(await provider.captureOrder("PP-5")).toEqual({ status: "paid", captureId: "CAP-5", amountCents: 149 });
  });

  const headers = new Headers({
    "paypal-transmission-id": "t-1",
    "paypal-transmission-time": "2026-11-04T10:00:00Z",
    "paypal-transmission-sig": "sig",
    "paypal-cert-url": "https://api.sandbox.paypal.com/cert.pem",
    "paypal-auth-algo": "SHA256withRSA",
  });
  const verify = (status: string) => ({ "POST /v1/notifications/verify-webhook-signature": [{ body: { verification_status: status } }] });

  it("verifies the signature with PayPal before trusting an event (FR-SHOP-06)", async () => {
    const body = JSON.stringify({ id: "WH-EVT-1", event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { id: "CAP-1", amount: { value: "1.49" }, custom_id: input.orderRef, supplementary_data: { related_ids: { order_id: "PP-1" } } } });
    const { provider, calls } = paypalWith(verify("SUCCESS"));
    expect(await provider.verifyWebhook(body, headers)).toEqual({
      eventId: "WH-EVT-1",
      rawType: "PAYMENT.CAPTURE.COMPLETED",
      type: "paid",
      providerOrderId: "PP-1",
      captureId: "CAP-1",
      orderRef: input.orderRef,
      amountCents: 149,
    });
    const check = calls.find((call) => call.path === "/v1/notifications/verify-webhook-signature")?.body as { webhook_id: string; transmission_id: string };
    expect(check.webhook_id).toBe("WH-1");
    expect(check.transmission_id).toBe("t-1");

    await expect(paypalWith(verify("FAILURE")).provider.verifyWebhook(body, headers)).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(paypalWith({}).provider.verifyWebhook(body, new Headers())).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(paypalWith({}).provider.verifyWebhook("not json", headers)).rejects.toBeInstanceOf(WebhookSignatureError);
  });

  it("maps denied, refunded and disputed events", async () => {
    const run = async (event: object) => paypalWith(verify("SUCCESS")).provider.verifyWebhook(JSON.stringify(event), headers);
    expect(await run({ id: "e1", event_type: "PAYMENT.CAPTURE.DENIED", resource: { id: "CAP-9" } })).toMatchObject({ type: "failed", captureId: "CAP-9" });
    expect(
      await run({
        id: "e2",
        event_type: "PAYMENT.CAPTURE.REFUNDED",
        resource: { id: "REF-1", amount: { value: "1.49" }, links: [{ rel: "self", href: "https://api/v2/payments/refunds/REF-1" }, { rel: "up", href: "https://api/v2/payments/captures/CAP-1" }] },
      }),
    ).toMatchObject({ type: "refunded", captureId: "CAP-1", amountCents: 149 });
    expect(await run({ id: "e3", event_type: "CUSTOMER.DISPUTE.CREATED", resource: { disputed_transactions: [{ seller_transaction_id: "CAP-1" }] } })).toMatchObject({ type: "disputed", captureId: "CAP-1" });
    expect(await run({ id: "e4", event_type: "BILLING.PLAN.CREATED", resource: {} })).toBeNull();
    expect(
      await run({
        id: "e5",
        event_type: "CHECKOUT.ORDER.APPROVED",
        resource: { id: "PP-1", custom_id: input.orderRef, amount: { value: "1.49" } },
      }),
    ).toMatchObject({ type: "approved", providerOrderId: "PP-1", orderRef: input.orderRef, amountCents: 149 });
  });

  it("refunds a capture with a request id so a repeat is safe", async () => {
    const { provider, calls } = paypalWith({ "POST /v2/payments/captures/CAP-1/refund": [{ body: { id: "REF-1" } }] });
    expect(await provider.refund("CAP-1")).toEqual({ refundId: "REF-1" });
    expect(calls.find((call) => call.path.endsWith("/refund"))?.headers["PayPal-Request-Id"]).toBe("refund-CAP-1-full");
  });
});
