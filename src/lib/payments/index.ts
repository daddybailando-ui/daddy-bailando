import { createPayPalProvider } from "./paypal";
import { createStripeProvider } from "./stripe";
import { isProviderName, PROVIDER_NAMES, type PaymentProvider, type ProviderName } from "./types";

export * from "./types";

/**
 * Providers are built from environment variables on first use (FR-SHOP-18): sandbox keys on staging,
 * live keys only in production. Keys never leave the server.
 */
const providers: Partial<Record<ProviderName, PaymentProvider>> = {};

export function getProvider(name: ProviderName): PaymentProvider {
  const existing = providers[name];
  if (existing) return existing;
  const created =
    name === "stripe"
      ? createStripeProvider({
          secretKey: process.env.STRIPE_SECRET_KEY,
          webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
        })
      : createPayPalProvider({
          clientId: process.env.PAYPAL_CLIENT_ID,
          clientSecret: process.env.PAYPAL_CLIENT_SECRET,
          webhookId: process.env.PAYPAL_WEBHOOK_ID,
          env: process.env.PAYPAL_ENV,
        });
  providers[name] = created;
  return created;
}

/** Providers that have keys, in the order they are offered: Stripe first, PayPal second (decision 4). */
export function configuredProviders(): ProviderName[] {
  return PROVIDER_NAMES.filter((name) => getProvider(name).configured());
}

export function parseProvider(value: unknown): ProviderName | null {
  return isProviderName(value) ? value : null;
}
