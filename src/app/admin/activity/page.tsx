import { desc } from "drizzle-orm";
import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { getDb } from "@/lib/db/client";
import { auditLog } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

/** FR-ADM-15: activity log visible to Carl and Laszlo. Every admin change is recorded. */
export default async function ActivityPage() {
  await requireAdmin("audit");
  const db = getDb();
  const rows = db ? await db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(200) : [];
  return (
    <div className="flex flex-col gap-6">
      <h1 className="type-h1">Activity log</h1>
      <DbNotice />
      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[640px] text-left">
          <caption className="sr-only">Recent admin activity</caption>
          <thead className="bg-surface text-soft">
            <tr>
              <th scope="col" className="p-2">When</th>
              <th scope="col" className="p-2">Who</th>
              <th scope="col" className="p-2">Action</th>
              <th scope="col" className="p-2">Target</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="type-small p-2 text-soft">{row.createdAt.toLocaleString("en-GB")}</td>
                <td className="p-2">{row.actor}</td>
                <td className="p-2">{row.action}</td>
                <td className="type-small p-2 text-soft">{row.target ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
