/**
 * Payment provider interface (FR-SHOP-14, decision 4). Pages and routes only talk to this; a
 * provider can be added without changing them. No card data ever reaches the portal (FR-SHOP-04).
 */
export type ProviderName = "stripe" | "paypal";

export const PROVIDER_NAMES: ReadonlyArray<ProviderName> = ["stripe", "paypal"];

export function isProviderName(value: unknown): value is ProviderName {
  return typeof value === "string" && (PROVIDER_NAMES as readonly string[]).includes(value);
}

export type OrderLine = { title: string; format: string; amountCents: number };

export type CreateOrderInput = {
  /** Our own order id, stored with the payment so a webhook can find the order. */
  orderRef: string;
  email: string;
  locale: string;
  lines: ReadonlyArray<OrderLine>;
  /** What the buyer pays, in euro cents. Always read from the database. */
  totalCents: number;
  currency: "EUR";
  /** Where the visitor lands after paying. */
  successUrl: string;
  /** Where the visitor lands after cancelling (FR-SHOP-17). */
  cancelUrl: string;
};

export type CreatedOrder = {
  providerOrderId: string;
  /** The provider's payment page. */
  redirectUrl: string;
};

export type CaptureResult =
  | { status: "paid"; captureId: string; amountCents: number | null }
  | { status: "pending" }
  | { status: "failed" };

export type PaymentEventType = "paid" | "failed" | "refunded" | "disputed" | "approved";

/** A verified webhook, reduced to what the portal acts on. */
export type PaymentEvent = {
  /** Provider event id; the same id never creates two orders (FR-SHOP-06). */
  eventId: string;
  /** The provider's own event name, for the log. */
  rawType: string;
  type: PaymentEventType;
  /** Provider order or checkout session id, when the event carries it. */
  providerOrderId: string | null;
  /** Capture or payment id, when the event carries it. */
  captureId: string | null;
  /** The orderRef given at creation, when the event carries it. */
  orderRef: string | null;
  amountCents: number | null;
};

export class WebhookSignatureError extends Error {
  constructor(message = "Webhook signature could not be verified") {
    super(message);
    this.name = "WebhookSignatureError";
  }
}

export interface PaymentProvider {
  readonly name: ProviderName;
  /** True when the keys for this provider are set. */
  configured(): boolean;
  createOrder(input: CreateOrderInput): Promise<CreatedOrder>;
  /** Asks the provider whether the order is paid; PayPal captures here (FR-SHOP-05). */
  captureOrder(providerOrderId: string): Promise<CaptureResult>;
  /**
   * Checks the signature and reduces the event. Returns null for events the portal ignores and
   * throws WebhookSignatureError when the signature is wrong (FR-SHOP-06).
   */
  verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent | null>;
  refund(captureId: string, amountCents?: number): Promise<{ refundId: string }>;
}
