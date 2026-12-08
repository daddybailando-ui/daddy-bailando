import { z } from "zod";
import {
  WebhookSignatureError,
  type CaptureResult,
  type CreateOrderInput,
  type CreatedOrder,
  type PaymentEvent,
  type PaymentProvider,
} from "./types";

export type PayPalConfig = {
  clientId: string | undefined;
  clientSecret: string | undefined;
  webhookId: string | undefined;
  /** "sandbox" on staging, "live" only in production (FR-SHOP-18). */
  env: string | undefined;
  brandName?: string;
  /** For tests. */
  fetchImpl?: typeof fetch;
};

const tokenSchema = z.object({ access_token: z.string(), expires_in: z.number() });

const linkSchema = z.object({ rel: z.string(), href: z.string() });

const captureSchema = z.object({
  id: z.string(),
  status: z.string(),
  amount: z.object({ value: z.string() }).optional(),
});

const orderSchema = z.object({
  id: z.string(),
  status: z.string(),
  links: z.array(linkSchema).optional(),
  purchase_units: z
    .array(z.object({ payments: z.object({ captures: z.array(captureSchema).optional() }).optional() }))
    .optional(),
});

const webhookSchema = z.object({
  id: z.string(),
  event_type: z.string(),
  resource: z
    .object({
      id: z.string().optional(),
      status: z.string().optional(),
      custom_id: z.string().optional(),
      amount: z.object({ value: z.string() }).optional(),
      links: z.array(linkSchema).optional(),
      purchase_units: z.array(z.object({ custom_id: z.string().optional() })).optional(),
      supplementary_data: z
        .object({ related_ids: z.object({ order_id: z.string().optional() }).optional() })
        .optional(),
      disputed_transactions: z.array(z.object({ seller_transaction_id: z.string().optional() })).optional(),
    })
    .optional(),
});

const verifySchema = z.object({ verification_status: z.string() });

function toCents(value: string | undefined): number | null {
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) : null;
}

function toValue(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * PayPal Orders v2 over plain HTTPS (no SDK). The visitor approves on PayPal, then the portal
 * captures on return; the webhook is the safety net (FR-SHOP-05, FR-SHOP-06).
 */
export function createPayPalProvider(config: PayPalConfig): PaymentProvider {
  const http = config.fetchImpl ?? fetch;
  const base = config.env === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  let token: { value: string; expiresAt: number } | null = null;

  async function accessToken(): Promise<string> {
    if (token && token.expiresAt > Date.now() + 30_000) return token.value;
    if (!config.clientId || !config.clientSecret) throw new Error("PayPal is not configured");
    const response = await http(`${base}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!response.ok) throw new Error(`PayPal sign-in failed (${response.status})`);
    const parsed = tokenSchema.parse(await response.json());
    token = { value: parsed.access_token, expiresAt: Date.now() + parsed.expires_in * 1000 };
    return token.value;
  }

  async function call(path: string, init: { method: string; body?: unknown; requestId?: string }): Promise<Response> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
    };
    if (init.requestId) headers["PayPal-Request-Id"] = init.requestId;
    return http(`${base}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  }

  function completedCapture(order: z.infer<typeof orderSchema>) {
    const captures = order.purchase_units?.flatMap((unit) => unit.payments?.captures ?? []) ?? [];
    return captures.find((capture) => capture.status === "COMPLETED") ?? null;
  }

  return {
    name: "paypal",

    configured: () => Boolean(config.clientId && config.clientSecret && config.webhookId),

    async createOrder(input: CreateOrderInput): Promise<CreatedOrder> {
      const response = await call("/v2/checkout/orders", {
        method: "POST",
        requestId: `create-${input.orderRef}`,
        body: {
          intent: "CAPTURE",
          purchase_units: [
            {
              reference_id: input.orderRef,
              custom_id: input.orderRef,
              description: input.lines.map((line) => `${line.title} (${line.format.toUpperCase()})`).join(", ").slice(0, 120),
              amount: { currency_code: input.currency, value: toValue(input.totalCents) },
            },
          ],
          payment_source: {
            paypal: {
              experience_context: {
                brand_name: config.brandName ?? "Daddy Bailando",
                user_action: "PAY_NOW",
                shipping_preference: "NO_SHIPPING",
                return_url: input.successUrl,
                cancel_url: input.cancelUrl,
              },
            },
          },
        },
      });
      if (!response.ok) throw new Error(`PayPal could not create the order (${response.status})`);
      const order = orderSchema.parse(await response.json());
      const link = order.links?.find((item) => item.rel === "payer-action") ?? order.links?.find((item) => item.rel === "approve");
      if (!link) throw new Error("PayPal did not return an approval address");
      return { providerOrderId: order.id, redirectUrl: link.href };
    },

    async captureOrder(providerOrderId: string): Promise<CaptureResult> {
      const lookup = await call(`/v2/checkout/orders/${encodeURIComponent(providerOrderId)}`, { method: "GET" });
      if (!lookup.ok) throw new Error(`PayPal order lookup failed (${lookup.status})`);
      let order = orderSchema.parse(await lookup.json());

      if (order.status === "APPROVED") {
        // The request id makes a repeated capture safe: PayPal answers with the first result.
        const captured = await call(`/v2/checkout/orders/${encodeURIComponent(providerOrderId)}/capture`, {
          method: "POST",
          body: {},
          requestId: `capture-${providerOrderId}`,
        });
        if (!captured.ok) {
          // Someone else (the webhook or a second tab) may have captured already; read the order again.
          const again = await call(`/v2/checkout/orders/${encodeURIComponent(providerOrderId)}`, { method: "GET" });
          if (!again.ok) throw new Error(`PayPal capture failed (${captured.status})`);
          order = orderSchema.parse(await again.json());
        } else {
          order = orderSchema.parse(await captured.json());
        }
      }

      if (order.status === "VOIDED") return { status: "failed" };
      const capture = order.status === "COMPLETED" ? completedCapture(order) : null;
      if (!capture) return { status: "pending" };
      // FR-SHOP-05: only a complete capture counts.
      return { status: "paid", captureId: capture.id, amountCents: toCents(capture.amount?.value) };
    },

    async verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent | null> {
      const transmissionId = headers.get("paypal-transmission-id");
      const transmissionTime = headers.get("paypal-transmission-time");
      const transmissionSig = headers.get("paypal-transmission-sig");
      const certUrl = headers.get("paypal-cert-url");
      const authAlgo = headers.get("paypal-auth-algo");
      if (!transmissionId || !transmissionTime || !transmissionSig || !certUrl || !authAlgo || !config.webhookId) {
        throw new WebhookSignatureError();
      }
      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        throw new WebhookSignatureError();
      }

      const check = await call("/v1/notifications/verify-webhook-signature", {
        method: "POST",
        body: {
          auth_algo: authAlgo,
          cert_url: certUrl,
          transmission_id: transmissionId,
          transmission_sig: transmissionSig,
          transmission_time: transmissionTime,
          webhook_id: config.webhookId,
          webhook_event: parsedBody,
        },
      });
      if (!check.ok) throw new WebhookSignatureError();
      const verdict = verifySchema.safeParse(await check.json());
      if (!verdict.success || verdict.data.verification_status !== "SUCCESS") throw new WebhookSignatureError();

      const event = webhookSchema.safeParse(parsedBody);
      if (!event.success) return null;
      const { id, event_type: rawType, resource } = event.data;

      switch (rawType) {
        case "CHECKOUT.ORDER.APPROVED":
          return {
            eventId: id,
            rawType,
            type: "approved",
            providerOrderId: resource?.id ?? null,
            captureId: null,
            orderRef: resource?.custom_id ?? resource?.purchase_units?.[0]?.custom_id ?? null,
            amountCents: toCents(resource?.amount?.value),
          };
        case "PAYMENT.CAPTURE.COMPLETED":
        case "PAYMENT.CAPTURE.DENIED":
          return {
            eventId: id,
            rawType,
            type: rawType === "PAYMENT.CAPTURE.COMPLETED" ? "paid" : "failed",
            providerOrderId: resource?.supplementary_data?.related_ids?.order_id ?? null,
            captureId: resource?.id ?? null,
            orderRef: resource?.custom_id ?? null,
            amountCents: toCents(resource?.amount?.value),
          };
        case "PAYMENT.CAPTURE.REFUNDED": {
          // The resource is the refund; its "up" link points at the capture.
          const up = resource?.links?.find((link) => link.rel === "up")?.href ?? "";
          const captureId = /\/captures\/([^/?]+)/.exec(up)?.[1] ?? null;
          return {
            eventId: id,
            rawType,
            type: "refunded",
            providerOrderId: null,
            captureId,
            orderRef: null,
            amountCents: toCents(resource?.amount?.value),
          };
        }
        case "CUSTOMER.DISPUTE.CREATED":
          return {
            eventId: id,
            rawType,
            type: "disputed",
            providerOrderId: null,
            captureId: resource?.disputed_transactions?.[0]?.seller_transaction_id ?? null,
            orderRef: null,
            amountCents: null,
          };
        default:
          return null;
      }
    },

    async refund(captureId: string, amountCents?: number) {
      const response = await call(`/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
        method: "POST",
        requestId: `refund-${captureId}-${amountCents ?? "full"}`,
        body: amountCents === undefined ? {} : { amount: { value: toValue(amountCents), currency_code: "EUR" } },
      });
      if (!response.ok) throw new Error(`PayPal refund failed (${response.status})`);
      const parsed = z.object({ id: z.string() }).parse(await response.json());
      return { refundId: parsed.id };
    },
  };
}
