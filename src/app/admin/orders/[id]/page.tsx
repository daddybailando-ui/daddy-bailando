import Link from "next/link";
import { notFound } from "next/navigation";
import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { getOrderById } from "@/lib/data/orders";
import { getDb } from "@/lib/db/client";
import { formatMoney } from "@/lib/money";
import { OrderActions } from "../OrderActions";

export const dynamic = "force-dynamic";

/** One order with downloads and admin actions (FR-SHOP-11). */
export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("orders");
  const { id } = await params;
  const db = getDb();
  if (!db) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="type-h1">Order</h1>
        <DbNotice />
      </div>
    );
  }
  const order = await getOrderById(db, id);
  if (!order) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="type-small text-soft">
          <Link href="/admin/orders" className="hover:underline">
            Orders
          </Link>
        </p>
        <h1 className="type-h1">{order.number}</h1>
        <p className="text-soft">
          {order.status} · {order.provider} · {order.createdAt.toLocaleString("en-GB")}
        </p>
      </div>

      <dl className="grid max-w-2xl grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
        <dt className="text-soft">Email</dt>
        <dd>{order.email}</dd>
        <dt className="text-soft">Locale</dt>
        <dd>{order.locale}</dd>
        <dt className="text-soft">Provider order</dt>
        <dd className="type-numbers break-all">{order.providerOrderId}</dd>
        <dt className="text-soft">Capture</dt>
        <dd className="type-numbers break-all">{order.providerCaptureId ?? "—"}</dd>
        <dt className="text-soft">Net</dt>
        <dd className="type-numbers">{formatMoney(order.netCents, "en", order.currency)}</dd>
        <dt className="text-soft">VAT</dt>
        <dd className="type-numbers">{formatMoney(order.vatCents, "en", order.currency)}</dd>
        <dt className="text-soft">Total</dt>
        <dd className="type-numbers">{formatMoney(order.amountCents, "en", order.currency)}</dd>
        <dt className="text-soft">Buyer page</dt>
        <dd>
          <Link href={`/orders/${order.token}`} className="break-all text-accent-hover hover:underline" target="_blank">
            /orders/{order.token}
          </Link>
        </dd>
      </dl>

      <OrderActions orderId={order.id} status={order.status} />

      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[560px] text-left">
          <caption className="sr-only">Order items</caption>
          <thead className="bg-surface text-soft">
            <tr>
              <th scope="col" className="p-2">
                Song
              </th>
              <th scope="col" className="p-2">
                Format
              </th>
              <th scope="col" className="p-2">
                Price
              </th>
              <th scope="col" className="p-2">
                Downloads left
              </th>
              <th scope="col" className="p-2">
                Expires
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {order.items.map((item) => (
              <tr key={item.itemId}>
                <td className="p-2">{item.title}</td>
                <td className="p-2">{item.format}</td>
                <td className="type-numbers p-2">{formatMoney(item.priceCents, "en", order.currency)}</td>
                <td className="type-numbers p-2">
                  {item.download ? (item.download.usable ? item.download.downloadsLeft : "0 (unusable)") : "—"}
                </td>
                <td className="type-small p-2 text-soft">
                  {item.download ? item.download.expiresAt.toLocaleString("en-GB") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
