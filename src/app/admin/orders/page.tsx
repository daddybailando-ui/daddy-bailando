import Link from "next/link";
import { DbNotice } from "@/components/admin/DbRequired";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { requireAdmin } from "@/lib/admin/auth";
import { listOrdersAdmin, type OrderView } from "@/lib/data/orders";
import { getDb } from "@/lib/db/client";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

const STATUSES: ReadonlyArray<OrderView["status"]> = ["created", "paid", "failed", "refunded", "disputed"];

type SearchParams = { q?: string; status?: string };

/** Admin order list with status filter, search and CSV export (FR-SHOP-11, FR-SHOP-13). */
export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("orders");
  const { q, status } = await searchParams;
  const validStatus = STATUSES.find((value) => value === status);
  const db = getDb();
  const rows = db ? await listOrdersAdmin(db, { q, status: validStatus, limit: 200 }) : [];
  const exportQuery = new URLSearchParams();
  if (q) exportQuery.set("q", q);
  if (validStatus) exportQuery.set("status", validStatus);
  const exportHref = `/api/admin/orders/export${exportQuery.size > 0 ? `?${exportQuery}` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-h1">Orders</h1>
        <Button href={exportHref} variant="secondary">
          Export CSV
        </Button>
      </div>
      <DbNotice />

      <form method="get" className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
        <Input name="q" defaultValue={q ?? ""} placeholder="Search email, order id or provider id" aria-label="Search orders" />
        <Select name="status" defaultValue={validStatus ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[720px] text-left">
          <caption className="sr-only">Orders</caption>
          <thead className="bg-surface text-soft">
            <tr>
              <th scope="col" className="p-2">
                When
              </th>
              <th scope="col" className="p-2">
                Number
              </th>
              <th scope="col" className="p-2">
                Email
              </th>
              <th scope="col" className="p-2">
                Songs
              </th>
              <th scope="col" className="p-2">
                Status
              </th>
              <th scope="col" className="p-2">
                Provider
              </th>
              <th scope="col" className="p-2">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-soft">
                  No orders match.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="type-small p-2 text-soft">{row.createdAt.toLocaleString("en-GB")}</td>
                  <td className="p-2">
                    <Link href={`/admin/orders/${row.id}`} className="font-heading font-medium text-accent-hover hover:underline">
                      {row.number}
                    </Link>
                  </td>
                  <td className="p-2">{row.email}</td>
                  <td className="type-small p-2 text-soft">{row.songs.join(", ")}</td>
                  <td className="p-2">{row.status}</td>
                  <td className="p-2">{row.provider}</td>
                  <td className="type-numbers p-2">{formatMoney(row.amountCents, "en", row.currency)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
