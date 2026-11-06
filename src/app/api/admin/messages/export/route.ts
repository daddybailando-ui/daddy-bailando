import { desc } from "drizzle-orm";
import { adminRoute } from "@/lib/admin/api";
import { notifySignups } from "@/lib/db/schema";
import { csvRow } from "@/lib/shop/csv";

/** Notify-me CSV export for Carl (M8 admin). */
export const GET = adminRoute("messages", async (_request, { db }) => {
  const rows = await db.select().from(notifySignups).orderBy(desc(notifySignups.createdAt)).limit(5000);
  const lines = [
    csvRow(["email", "purpose", "locale", "confirmed_at", "consent_at", "created_at"]),
    ...rows.map((row) =>
      csvRow([
        row.email,
        row.purpose,
        row.locale,
        row.confirmedAt?.toISOString() ?? "",
        row.consentAt.toISOString(),
        row.createdAt.toISOString(),
      ]),
    ),
  ];
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(`${lines.join("\r\n")}\r\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="notify-signups-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
