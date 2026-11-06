import { adminRoute } from "@/lib/admin/api";
import { listOrdersAdmin, type OrderView } from "@/lib/data/orders";
import { csvRow } from "@/lib/shop/csv";

const STATUSES: ReadonlyArray<OrderView["status"]> = ["created", "paid", "failed", "refunded", "disputed"];

/** CSV export for the accountant (FR-SHOP-13). Includes the provider; cells are formula-safe. */
export const GET = adminRoute("orders", async (request, { db }) => {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? undefined;
  const statusParam = url.searchParams.get("status");
  const status = STATUSES.find((value) => value === statusParam);
  const rows = await listOrdersAdmin(db, { q, status, limit: 5000 });

  const lines = [
    csvRow([
      "number",
      "created_at",
      "email",
      "status",
      "provider",
      "provider_order_id",
      "provider_capture_id",
      "net_cents",
      "vat_cents",
      "total_cents",
      "currency",
      "songs",
    ]),
    ...rows.map((row) =>
      csvRow([
        row.number,
        row.createdAt.toISOString(),
        row.email,
        row.status,
        row.provider,
        row.providerOrderId,
        row.providerCaptureId,
        row.amountCents - row.vatCents,
        row.vatCents,
        row.amountCents,
        row.currency,
        row.songs.join("; "),
      ]),
    ),
  ];

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(`${lines.join("\r\n")}\r\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
