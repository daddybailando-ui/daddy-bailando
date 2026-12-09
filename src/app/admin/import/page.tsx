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
        Choose the audio files, or a whole folder. The title and genre are read from the tags saved in
        each file, so a spreadsheet is optional. A cover with the same file name still belongs to that
        song. Every row becomes a draft. Use Check first to test without saving.
      </p>
      <p className="text-soft">
        Columns: <code>{IMPORT_COLUMNS.join(", ")}</code>
      </p>
      <ImportForm />
    </div>
  );
}
