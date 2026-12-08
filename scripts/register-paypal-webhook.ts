import { PUBLIC_SITE_URL } from "../src/lib/site-url";

/**
 * Creates or reuses the PayPal webhook for this site (FR-SHOP-06, FR-SHOP-18).
 * Reads PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET and PAYPAL_ENV. Prints the webhook id to store as
 * PAYPAL_WEBHOOK_ID. Does not print secrets.
 */
const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
const env = process.env.PAYPAL_ENV === "live" ? "live" : "sandbox";
const base = env === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
const origin = (process.env.PAYPAL_WEBHOOK_URL?.trim() || PUBLIC_SITE_URL).replace(/\/$/, "");
const webhookUrl = origin.endsWith("/api/webhooks/paypal") ? origin : `${origin}/api/webhooks/paypal`;

const EVENT_TYPES = [
  "CHECKOUT.ORDER.APPROVED",
  "PAYMENT.CAPTURE.COMPLETED",
  "PAYMENT.CAPTURE.DENIED",
  "PAYMENT.CAPTURE.REFUNDED",
  "CUSTOMER.DISPUTE.CREATED",
] as const;

if (!clientId || !clientSecret) {
  console.error("PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET must be set");
  process.exit(1);
}

const tokenResponse = await fetch(`${base}/v1/oauth2/token`, {
  method: "POST",
  headers: {
    Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: "grant_type=client_credentials",
});
if (!tokenResponse.ok) {
  console.error(`PayPal sign-in failed (${tokenResponse.status})`);
  process.exit(1);
}
const tokenBody = (await tokenResponse.json()) as { access_token?: unknown };
if (typeof tokenBody.access_token !== "string") {
  console.error("PayPal sign-in did not return a token");
  process.exit(1);
}

async function paypal(path: string, init: { method: string; body?: unknown }) {
  return fetch(`${base}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${tokenBody.access_token}`,
      "Content-Type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const listed = await paypal("/v1/notifications/webhooks", { method: "GET" });
if (!listed.ok) {
  console.error(`PayPal could not list webhooks (${listed.status})`);
  process.exit(1);
}
const listBody = (await listed.json()) as { webhooks?: Array<{ id?: unknown; url?: unknown }> };
const existing = (listBody.webhooks ?? []).find((hook) => hook.url === webhookUrl);
if (typeof existing?.id === "string") {
  console.log(`existing webhook ${existing.id}`);
  console.log(`url ${webhookUrl}`);
  console.log(`env ${env}`);
  process.exit(0);
}

const created = await paypal("/v1/notifications/webhooks", {
  method: "POST",
  body: {
    url: webhookUrl,
    event_types: EVENT_TYPES.map((name) => ({ name })),
  },
});
if (!created.ok) {
  console.error(`PayPal could not create the webhook (${created.status})`);
  console.error(await created.text());
  process.exit(1);
}
const createdBody = (await created.json()) as { id?: unknown };
if (typeof createdBody.id !== "string") {
  console.error("PayPal did not return a webhook id");
  process.exit(1);
}
console.log(`created webhook ${createdBody.id}`);
console.log(`url ${webhookUrl}`);
console.log(`env ${env}`);
process.exit(0);
