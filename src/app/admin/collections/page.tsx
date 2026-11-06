import Link from "next/link";
import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { listAdminCollections } from "@/lib/data/collections";
import { getDb } from "@/lib/db/client";
import { NewCollectionForm } from "./NewCollectionForm";

export const dynamic = "force-dynamic";

/** FR-ADM-07: collections (albums and themes). */
export default async function AdminCollectionsPage() {
  await requireAdmin("collections");
  const db = getDb();
  const rows = db ? await listAdminCollections(db) : [];

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="type-h1">Collections</h1>
      <DbNotice />
      <p className="measure text-soft">
        A collection groups songs on its own page, for example an album. Open one to order its songs, write a
        description and choose the cover.
      </p>

      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[480px] border-collapse text-left">
          <caption className="sr-only">Collections</caption>
          <thead className="bg-surface text-soft">
            <tr>
              <th scope="col" className="p-2">Title</th>
              <th scope="col" className="p-2">Songs</th>
              <th scope="col" className="p-2">Published</th>
              <th scope="col" className="p-2">Page</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-6 text-soft">
                  No collections yet.
                </td>
              </tr>
            ) : null}
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface">
                <td className="p-2">
                  <Link href={`/admin/collections/${row.id}`} className="font-medium text-ink hover:underline">
                    {row.title}
                  </Link>
                </td>
                <td className="type-numbers p-2 text-soft">{row.songCount}</td>
                <td className="type-numbers p-2 text-soft">{row.publishedCount}</td>
                <td className="p-2">
                  {row.publishedCount > 0 ? (
                    <Link href={`/collections/${row.slug}`} className="text-accent hover:underline">
                      /collections/{row.slug}
                    </Link>
                  ) : (
                    <span className="text-soft">Not live yet</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <NewCollectionForm disabled={!db} />
    </div>
  );
}
