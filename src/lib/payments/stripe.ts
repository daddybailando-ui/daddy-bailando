import Stripe from "stripe";
import {
  WebhookSignatureError,
  type CaptureResult,
  type CreateOrderInput,
  type CreatedOrder,
  type PaymentEvent,
  type PaymentProvider,
} from "./types";

export type StripeConfig = {
  secretKey: string | undefined;
  webhookSecret: string | undefined;
  /** For tests. */
  client?: Stripe;
};

const STRIPE_LOCALES = new Set(["en", "de", "es", "fr"]);

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/**
 * Stripe Checkout (hosted payment page, so no card data touches the portal). The order is saved
 * as "created" first and only becomes "paid" from a verified event or a confirmed session.
 */
export function createStripeProvider(config: StripeConfig): PaymentProvider {
  let cached: Stripe | null = config.client ?? null;
  const client = (): Stripe => {
    if (!config.secretKey && !cached) throw new Error("Stripe is not configured");
    cached ??= new Stripe(config.secretKey ?? "");
    return cached;
  };

  return {
    name: "stripe",

    configured: () => Boolean(config.secretKey && config.webhookSecret),

    async createOrder(input: CreateOrderInput): Promise<CreatedOrder> {
      const session = await client().checkout.sessions.create({
        mode: "payment",
        client_reference_id: input.orderRef,
        customer_email: input.email,
        locale: STRIPE_LOCALES.has(input.locale) ? (input.locale as "en" | "de" | "es" | "fr") : "auto",
        line_items: input.lines.map((line) => ({
          quantity: 1,
          price_data: {
            currency: input.currency.toLowerCase(),
            unit_amount: line.amountCents,
            product_data: { name: `${line.title} (${line.format.toUpperCase()})` },
          },
        })),
        payment_intent_data: { metadata: { orderRef: input.orderRef } },
        metadata: { orderRef: input.orderRef },
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
      });
      if (!session.url) throw new Error("Stripe did not return a payment page address");
      return { providerOrderId: session.id, redirectUrl: session.url };
    },

    async captureOrder(providerOrderId: string): Promise<CaptureResult> {
      const session = await client().checkout.sessions.retrieve(providerOrderId);
      if (session.payment_status === "paid") {
        const captureId = idOf(session.payment_intent);
        if (!captureId) return { status: "pending" };
        return { status: "paid", captureId, amountCents: session.amount_total ?? null };
      }
      return session.status === "expired" ? { status: "failed" } : { status: "pending" };
    },

    async verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent | null> {
      const signature = headers.get("stripe-signature");
      if (!signature || !config.webhookSecret) throw new WebhookSignatureError();
      let event: Stripe.Event;
      try {
        event = await client().webhooks.constructEventAsync(rawBody, signature, config.webhookSecret);
      } catch {
        throw new WebhookSignatureError();
      }

      switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
          const session = event.data.object;
          // A delayed payment method completes first and pays later; wait for the success event.
          if (session.payment_status !== "paid") return null;
          return {
            eventId: event.id,
            rawType: event.type,
            type: "paid",
            providerOrderId: session.id,
            captureId: idOf(session.payment_intent),
            orderRef: session.client_reference_id ?? null,
            amountCents: session.amount_total ?? null,
          };
        }
        case "checkout.session.async_payment_failed":
        case "checkout.session.expired": {
          const session = event.data.object;
          return {
            eventId: event.id,
            rawType: event.type,
            type: "failed",
            providerOrderId: session.id,
            captureId: null,
            orderRef: session.client_reference_id ?? null,
            amountCents: null,
          };
        }
        case "charge.refunded": {
          const charge = event.data.object;
          return {
            eventId: event.id,
            rawType: event.type,
            type: "refunded",
            providerOrderId: null,
            captureId: idOf(charge.payment_intent),
            orderRef: null,
            amountCents: charge.amount_refunded ?? null,
          };
        }
        case "charge.dispute.created": {
          const dispute = event.data.object;
          return {
            eventId: event.id,
            rawType: event.type,
            type: "disputed",
            providerOrderId: null,
            captureId: idOf(dispute.payment_intent),
            orderRef: null,
            amountCents: null,
          };
        }
        default:
          return null;
      }
    },

    async refund(captureId: string, amountCents?: number) {
      const refund = await client().refunds.create({
        payment_intent: captureId,
        ...(amountCents !== undefined ? { amount: amountCents } : {}),
      });
      return { refundId: refund.id };
    },
  };
}
