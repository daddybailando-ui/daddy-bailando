import { desc } from "drizzle-orm";
import { DbNotice } from "@/components/admin/DbRequired";
import { Button } from "@/components/ui/Button";
import { requireAdmin } from "@/lib/admin/auth";
import { listContactMessagesAdmin } from "@/lib/data/requests";
import { getDb } from "@/lib/db/client";
import { notifySignups } from "@/lib/db/schema";
import { StatusActions } from "../requests/StatusActions";

export const dynamic = "force-dynamic";

/** Contact messages and notify-me list with CSV export (M8 admin). */
export default async function AdminMessagesPage() {
  await requireAdmin("messages");
  const db = getDb();
  const messages = db ? await listContactMessagesAdmin(db) : [];
  const signups = db
    ? await db.select().from(notifySignups).orderBy(desc(notifySignups.createdAt)).limit(500)
    : [];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-h1">Messages and sign-ups</h1>
        <Button href="/api/admin/messages/export" variant="secondary">
          Export notify-me CSV
        </Button>
      </div>
      <DbNotice />

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Contact messages</h2>
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[640px] text-left">
            <thead className="bg-surface text-soft">
              <tr>
                <th scope="col" className="p-2">
                  When
                </th>
                <th scope="col" className="p-2">
                  From
                </th>
                <th scope="col" className="p-2">
                  Topic
                </th>
                <th scope="col" className="p-2">
                  Message
                </th>
                <th scope="col" className="p-2">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {messages.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-soft">
                    None yet.
                  </td>
                </tr>
              ) : (
                messages.map((row) => (
                  <tr key={row.id}>
                    <td className="type-small p-2 text-soft">{row.createdAt.toLocaleString("en-GB")}</td>
                    <td className="p-2">
                      {row.name}
                      <br />
                      <span className="type-small text-soft">{row.email}</span>
                    </td>
                    <td className="p-2">{row.topic}</td>
                    <td className="max-w-sm truncate p-2 text-soft" title={row.message}>
                      {row.message}
                    </td>
                    <td className="p-2">
                      <StatusActions kind="contact" id={row.id} status={row.status} allowDecision={false} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Notify-me sign-ups</h2>
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[560px] text-left">
            <thead className="bg-surface text-soft">
              <tr>
                <th scope="col" className="p-2">
                  When
                </th>
                <th scope="col" className="p-2">
                  Email
                </th>
                <th scope="col" className="p-2">
                  Purpose
                </th>
                <th scope="col" className="p-2">
                  Confirmed
                </th>
                <th scope="col" className="p-2">
                  Locale
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {signups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-soft">
                    None yet.
                  </td>
                </tr>
              ) : (
                signups.map((row) => (
                  <tr key={row.id}>
                    <td className="type-small p-2 text-soft">{row.createdAt.toLocaleString("en-GB")}</td>
                    <td className="p-2">{row.email}</td>
                    <td className="p-2">{row.purpose}</td>
                    <td className="p-2">{row.confirmedAt ? row.confirmedAt.toLocaleString("en-GB") : "pending"}</td>
                    <td className="p-2">{row.locale}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}