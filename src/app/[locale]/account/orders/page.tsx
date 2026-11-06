import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AccountNav } from "@/components/account/AccountNav";
import { Button } from "@/components/ui/Button";
import { isLocale } from "@/i18n/routing";
import { requireSession } from "@/lib/auth/session";
import { listOrdersForAccount } from "@/lib/data/orders";
import { getDb } from "@/lib/db/client";
import { formatMoney } from "@/lib/money";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "accountOrders" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** Past orders with a link back to each download page (FR-ACC-02). */
export default async function AccountOrdersPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const account = await requireSession(locale, "/account/orders");
  const db = getDb();
  if (!db) return null;

  const [t, orders] = await Promise.all([getTranslations("accountOrders"), listOrdersForAccount(db, account.id)]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <div className="container-page section flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="type-display">{t("title")}</h1>
      </header>

      <AccountNav current="orders" />

      {orders.length === 0 ? (
        <div className="card-surface flex flex-col items-start gap-4 p-6" data-testid="orders-empty">
          <p className="text-soft">{t("empty")}</p>
          <Button href="/songs">{t("browse")}</Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-4" data-testid="orders-list">
          {orders.map((order) => (
            <li key={order.id} className="card-surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <p className="type-h3">{t("orderNumber", { number: order.number })}</p>
                <p className="text-soft">
                  {date.format(order.createdAt)} · {t(`status.${order.status === "paid" ? "paid" : order.status === "refunded" ? "refunded" : "disputed"}`)} ·{" "}
                  {formatMoney(order.amountCents, locale, order.currency)}
                </p>
                <p className="type-small text-faint">{order.items.map((item) => item.title).join(", ")}</p>
              </div>
              <Button href={`/orders/${order.token}`} variant="secondary">
                {t("open")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
