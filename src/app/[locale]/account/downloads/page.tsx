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
  const t = await getTranslations({ locale, namespace: "accountDownloads" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** Purchased tracks and their individual download links (FR-ACC-02). */
export default async function AccountDownloadsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const account = await requireSession(locale, "/account/downloads");
  const db = getDb();
  if (!db) return null;

  const [t, orders] = await Promise.all([
    getTranslations("accountDownloads"),
    listOrdersForAccount(db, account.id),
  ]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const paidOrders = orders.filter((order) => order.status === "paid");

  function downloadRow(order: (typeof paidOrders)[number], item: (typeof order.items)[number], showPrice: boolean) {
    return (
      <li
        key={item.itemId}
        className="flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <p className="type-h3">{item.title}</p>
          <p className="text-soft">
            {item.format.toUpperCase()}
            {showPrice ? ` · ${formatMoney(item.priceCents, locale, order.currency)}` : ""}
          </p>
          {item.download?.usable ? (
            <p className="type-small text-faint">
              {t("downloadsLeft", { count: item.download.downloadsLeft })} ·{" "}
              {t("validUntil", { date: date.format(item.download.expiresAt) })}
            </p>
          ) : (
            <p className="type-small text-faint">{item.download ? t("linkEnded") : t("downloadUnavailable")}</p>
          )}
        </div>
        {item.download?.usable ? (
          <Button href={`/download/${item.download.token}`} className="shrink-0">
            {t("download")}
          </Button>
        ) : (
          <Button href={`/orders/${order.token}`} variant="secondary" className="shrink-0">
            {t("openOrder")}
          </Button>
        )}
      </li>
    );
  }

  return (
    <div className="container-page section flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="type-display">{t("title")}</h1>
        <p className="text-soft">{t("intro")}</p>
      </header>
      <AccountNav current="downloads" />

      {paidOrders.length === 0 ? (
        <div className="card-surface flex flex-col items-start gap-4 p-6" data-testid="downloads-empty">
          <p className="text-soft">{t("empty")}</p>
          <Button href="/songs">{t("browse")}</Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-4" data-testid="downloads-list">
          {paidOrders.map((order) =>
            order.album ? (
              <li key={order.id} className="card-surface flex flex-col gap-4 p-5">
                <header className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="type-h3">{order.album.title}</h2>
                  <p className="type-numbers">
                    {t("albumTracks", { count: order.items.length })} ·{" "}
                    {formatMoney(order.amountCents, locale, order.currency)}
                  </p>
                </header>
                <ul className="flex flex-col gap-3">
                  {order.items.map((item) => downloadRow(order, item, false))}
                </ul>
              </li>
            ) : (
              order.items.map((item) => (
                <li key={item.itemId} className="card-surface p-5">
                  <ul>{downloadRow(order, item, true)}</ul>
                </li>
              ))
            ),
          )}
        </ul>
      )}
    </div>
  );
}
