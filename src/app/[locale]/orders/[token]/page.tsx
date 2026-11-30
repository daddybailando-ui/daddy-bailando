import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { NewLinkButton } from "@/components/order/NewLinkButton";
import { OrderRefresh } from "@/components/order/OrderRefresh";
import { PurchaseTracker } from "@/components/order/PurchaseTracker";
import { Button } from "@/components/ui/Button";
import { SuccessCheck } from "@/components/ui/Misc";
import { getOrderByToken, type OrderView } from "@/lib/data/orders";
import { getDb } from "@/lib/db/client";
import { sendOrderEmail } from "@/lib/email/order-emails";
import { formatMoney } from "@/lib/money";
import { getProvider } from "@/lib/payments";
import { getSiteSettings } from "@/lib/settings";
import { confirmPayment, deliveryFrom } from "@/lib/shop/service";
import { looksLikeToken } from "@/lib/shop/tokens";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "order" });
  // A private page: never in search results and never cached.
  return { title: t("title"), robots: { index: false, follow: false } };
}

const PROBLEMS = ["expired", "used", "cancelled", "unavailable", "invalid"] as const;
type Problem = (typeof PROBLEMS)[number];

function asProblem(value: string | string[] | undefined): Problem | null {
  const single = Array.isArray(value) ? value[0] : value;
  return PROBLEMS.find((problem) => problem === single) ?? null;
}

/**
 * The private order page (FR-SHOP-10): the order, its downloads, how many are left, and a button for
 * a new link. Found only by its long token. While a payment is still being confirmed the page
 * asks the provider itself, so PayPal completes here and a slow Stripe webhook does not matter.
 */
export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const db = getDb();
  if (!db || !looksLikeToken(token)) notFound();

  let order = await getOrderByToken(db, token);
  if (!order) notFound();
  const settings = await getSiteSettings();

  if (order.status === "created") {
    const confirmed = await confirmPayment(db, order, getProvider(order.provider), deliveryFrom(settings));
    if (confirmed.status !== order.status) order = (await getOrderByToken(db, token)) ?? order;
    // The page that confirms a payment first also sends the receipt; a webhook that got there first already did.
    if (confirmed.newlyPaid) await sendOrderEmail(db, order.id, "receipt");
  }

  const [t, problemParam] = await Promise.all([getTranslations("order"), searchParams]);
  const problem = asProblem(problemParam.problem);
  const money = (cents: number) => formatMoney(cents, locale, order.currency);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Europe/Berlin" }).format(order.createdAt);
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

  return (
    <div className="container-page section flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-3">
        {order.status === "paid" ? <SuccessCheck /> : null}
        <h1 className="type-h1">{t(`heading.${order.status}`)}</h1>
        <p className="measure text-soft">{t(`intro.${order.status}`, { email: order.email })}</p>
      </header>

      {problem ? (
        <p role="alert" className="rounded-card border border-warning p-4 text-warning" data-testid="order-problem">
          {t(`problem.${problem}`)}
        </p>
      ) : null}

      {order.status === "created" ? <OrderRefresh /> : null}
      {order.status === "paid" ? <PurchaseTracker orderKey={order.id} /> : null}

      {order.status === "paid" ? (
        <section aria-labelledby="downloads-title" className="flex flex-col gap-4">
          <h2 id="downloads-title" className="type-h2">
            {t("downloadsTitle")}
          </h2>
          <ul className="flex flex-col gap-3">
            {order.items.map((item) => (
              <li key={item.itemId} className="card-surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="type-h3">{item.title}</p>
                  <p className="type-small text-soft">
                    {item.format.toUpperCase()}
                    {item.download
                      ? ` · ${t("downloadsLeft", { count: item.download.downloadsLeft })} · ${t("validUntil", { date: dateTime.format(item.download.expiresAt) })}`
                      : ""}
                  </p>
                </div>
                {item.download?.usable ? (
                  <Button size="lg" href={`/download/${item.download.token}`}>
                    {t("download")}
                  </Button>
                ) : (
                  <p className="type-small text-soft" data-testid="download-unavailable">
                    {t("linkEnded")}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-col items-start gap-2">
            <NewLinkButton token={token} />
            <p className="type-small text-soft">{t("newLinkHint", { email: order.email })}</p>
          </div>
        </section>
      ) : null}

      <Receipt order={order} t={t} money={money} date={date} settings={settings} />

      <div className="flex flex-wrap gap-3">
        <Button href="/songs" variant="secondary" size="lg">
          {t("browseSongs")}
        </Button>
        <Button href="/contact?topic=download" variant="ghost" size="lg">
          {t("needHelp")}
        </Button>
      </div>
    </div>
  );
}

function Receipt({
  order,
  t,
  money,
  date,
  settings,
}: {
  order: OrderView;
  t: Awaited<ReturnType<typeof getTranslations<"order">>>;
  money: (cents: number) => string;
  date: string;
  settings: Awaited<ReturnType<typeof getSiteSettings>>;
}) {
  const seller = [settings.seller.name, settings.seller.address, settings.seller.vatId ? t("vatId", { id: settings.seller.vatId }) : null]
    .filter((part): part is string => Boolean(part))
    .join(", ");
  const pricesIncludeVat = order.amountCents === order.items.reduce((total, item) => total + item.priceCents, 0);
  const rows: Array<{ label: string; value: string; strong?: boolean }> = [
    { label: t("orderNumber"), value: order.number },
    { label: t("orderDate"), value: date },
    { label: t("paidWith"), value: t(order.provider === "paypal" ? "providerPaypal" : "providerStripe") },
    ...(order.album
      ? [{ label: t("albumPurchaseLine", { title: order.album.title }), value: money(order.amountCents) }]
      : order.items.map((item) => ({ label: `${item.title} (${item.format.toUpperCase()})`, value: money(item.priceCents) }))),
    { label: t("net"), value: money(order.netCents) },
    {
      label: pricesIncludeVat ? t("vatIncluded", { rate: settings.vatRatePercent }) : t("vat", { rate: settings.vatRatePercent }),
      value: money(order.vatCents),
    },
    { label: t("total"), value: money(order.amountCents), strong: true },
  ];
  return (
    <section aria-labelledby="receipt-title" className="card-surface flex flex-col gap-3 p-5 sm:p-6">
      <h2 id="receipt-title" className="type-h3">
        {t("receiptTitle")}
      </h2>
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 border-b border-line py-2 last:border-b-0">
            <dt className={row.strong ? "font-medium text-ink" : "text-soft"}>{row.label}</dt>
            <dd className={row.strong ? "type-numbers font-semibold" : "type-numbers"}>{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="type-small text-soft">{t("seller", { seller })}</p>
    </section>
  );
}
