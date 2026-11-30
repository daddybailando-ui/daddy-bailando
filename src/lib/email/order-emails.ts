import { getTranslations } from "next-intl/server";
import { getOrderById, type DeliverySettings, type OrderView } from "@/lib/data/orders";
import type { Db } from "@/lib/db/client";
import { coverUrl } from "@/lib/media";
import { formatMoney } from "@/lib/money";
import { loadOgTokens } from "@/lib/og-tokens";
import { absoluteUrl, localePath } from "@/lib/seo";
import { getSiteSettings, type SellerDetails } from "@/lib/settings";
import { renderEmail, type EmailContent } from "./layout";
import { sendEmail, type SendResult } from "./send";

export type Translate = (key: string, values?: Record<string, string | number>) => string;

export type OrderEmailContext = {
  t: Translate;
  siteUrl: string;
  seller: SellerDetails;
  vatRatePercent: number;
  delivery: DeliverySettings;
};

export type OrderEmailKind = "receipt" | "new-link";

/** The private order page address (FR-SHOP-10). */
export function orderPageUrl(siteUrl: string, order: Pick<OrderView, "token" | "locale">): string {
  return absoluteUrl(siteUrl, localePath(order.locale, `/orders/${order.token}`));
}

/**
 * Receipt and new-link emails (FR-SHOP-08, FR-SHOP-10, FR-SHOP-12). Pure: all words come in through
 * `t`, so the wording lives in the message files and the layout can be tested without a mail server.
 */
export function buildOrderEmail(kind: OrderEmailKind, order: OrderView, ctx: OrderEmailContext): EmailContent {
  const { t } = ctx;
  const locale = order.locale;
  const money = (cents: number) => formatMoney(cents, locale, order.currency);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Europe/Berlin" }).format(order.createdAt);

  const links = order.items.flatMap((item) =>
    item.download?.usable
      ? [
          {
            label: t("downloadLabel", { title: item.title, format: item.format.toUpperCase() }),
            url: absoluteUrl(ctx.siteUrl, `/download/${item.download.token}`),
          },
        ]
      : [],
  );

  const base = {
    lang: locale,
    links,
    button: { label: t("orderPageButton"), url: orderPageUrl(ctx.siteUrl, order) },
  };
  const validity = t("linkValidity", { days: ctx.delivery.expiryDays, limit: ctx.delivery.limit });

  if (kind === "new-link") {
    return {
      ...base,
      preheader: t("newLinkIntro"),
      heading: t("newLinkHeading"),
      paragraphs: [t("newLinkIntro"), validity],
      footer: [t("footer")],
    };
  }

  const rows = order.album
    ? [{ label: t("albumPurchaseLine", { title: order.album.title }), value: money(order.amountCents) }]
    : order.items.map((item) => ({
        label: `${item.title} (${item.format.toUpperCase()})`,
        value: money(item.priceCents),
      }));
  const itemsTotal = order.items.reduce((total, item) => total + item.priceCents, 0);
  const vatLabel = order.amountCents === itemsTotal
    ? t("vatIncluded", { rate: ctx.vatRatePercent })
    : t("vat", { rate: ctx.vatRatePercent });

  const seller = [ctx.seller.name, ctx.seller.address, ctx.seller.vatId ? t("vatId", { id: ctx.seller.vatId }) : null]
    .filter((part): part is string => Boolean(part))
    .join(", ");

  return {
    ...base,
    preheader: t("receiptIntro"),
    heading: t("receiptHeading"),
    paragraphs: [t("receiptIntro"), validity],
    table: {
      title: t("receiptTitle"),
      rows: [
        { label: t("orderNumber"), value: order.number },
        { label: t("orderDate"), value: date },
        { label: t("paidWith"), value: t(order.provider === "paypal" ? "providerPaypal" : "providerStripe") },
        ...rows,
        { label: t("net"), value: money(order.netCents) },
        { label: vatLabel, value: money(order.vatCents) },
        { label: t("total"), value: money(order.amountCents) },
      ],
      strongLastRow: true,
    },
    footer: [t("seller", { seller }), t("footer")],
  };
}

/**
 * Loads the order and sends the email in the language the buyer used (FR-SHOP-08). A paid order
 * only; the result tells the caller whether it went out so the admin can resend (FR-SHOP-11).
 */
export async function sendOrderEmail(db: Db, orderId: string, kind: OrderEmailKind): Promise<SendResult> {
  const order = await getOrderById(db, orderId);
  if (!order || order.status !== "paid") return { sent: false, reason: "failed" };

  const [settings, translator, tokens] = await Promise.all([
    getSiteSettings(),
    getTranslations({ locale: order.locale, namespace: "email" }),
    loadOgTokens(),
  ]);
  const t: Translate = (key, values) => translator(key as Parameters<typeof translator>[0], values);

  const content = buildOrderEmail(kind, order, {
    t,
    siteUrl: settings.siteUrl,
    seller: settings.seller,
    vatRatePercent: settings.vatRatePercent,
    delivery: { expiryDays: settings.downloadExpiryDays, limit: settings.downloadLimit },
  });
  const { html, text } = renderEmail(content, tokens);
  const subject =
    kind === "receipt"
      ? t("receiptSubject", { number: order.number })
      : t("newLinkSubject", { number: order.number });

  return sendEmail({ to: order.email, subject, html, text, replyTo: settings.contactEmail }, `order.${kind}:${order.number}`);
}
