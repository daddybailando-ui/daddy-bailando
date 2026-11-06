import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { getDb } from "@/lib/db/client";
import { pages } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

/** Editable page texts per language (About story and similar). */
export default async function AdminPagesPage() {
  await requireAdmin("pages");
  const db = getDb();
  const rows = db ? await db.select().from(pages).limit(200) : [];
  return (
    <div className="flex flex-col gap-6">
      <h1 className="type-h1">Page texts</h1>
      <DbNotice />
      <p className="text-soft">
        Bodies stored here override the translation defaults (for example <code>about.story</code>). A full editor lands
        with the press kit builder; until then insert rows in the database or through a later admin form.
      </p>
      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[560px] text-left">
          <thead className="bg-surface text-soft">
            <tr>
              <th scope="col" className="p-2">
                Key
              </th>
              <th scope="col" className="p-2">
                Locale
              </th>
              <th scope="col" className="p-2">
                Title
              </th>
              <th scope="col" className="p-2">
                Updated
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-4 text-soft">
                  No custom page texts yet. Public pages use the translation files.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="p-2">{row.key}</td>
                  <td className="p-2">{row.locale}</td>
                  <td className="p-2">{row.title ?? "—"}</td>
                  <td className="type-small p-2 text-soft">{row.updatedAt.toLocaleString("en-GB")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
