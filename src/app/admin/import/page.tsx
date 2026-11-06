import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { IMPORT_COLUMNS } from "@/lib/import/bulk-import";
import { ImportForm } from "./ImportForm";

export default async function ImportPage() {
  await requireAdmin("imports");
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="type-h1">Bulk import</h1>
      <DbNotice />
      <p className="measure text-soft">
        Choose the audio files and covers, then the spreadsheet saved as CSV. Files and covers match by
        file name: <code>song.wav</code> and <code>song.jpg</code> belong together. Every row becomes a
        draft, and you get a report of any errors. Use Check first to test without saving.
      </p>
      <p className="text-soft">
        Columns: <code>{IMPORT_COLUMNS.join(", ")}</code>
      </p>
      <ImportForm />
    </div>
  );
}
