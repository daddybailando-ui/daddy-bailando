"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Chip";
import { FormField } from "@/components/ui/Field";
import { importCsvFromTags, tagsFromAudioFile } from "@/lib/import/audio-file-tags";

type Report = {
  created: number;
  failed: number;
  rows: Array<{ row: number; title: string; ok: boolean; errors: string[]; songId?: string }>;
};

export function ImportForm() {
  const [files, setFiles] = useState<File[]>([]);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function uploadAll(batchId: string): Promise<Array<{ name: string; key: string }>> {
    const uploaded: Array<{ name: string; key: string }> = [];
    for (const [index, file] of files.entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}: ${file.name}`);
      const signed = await fetch("/api/admin/uploads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "import", ownerId: batchId, filename: file.name, contentType: file.type || "application/octet-stream" }),
      });
      const data = (await signed.json()) as { uploadUrl?: string; key?: string; error?: string };
      if (!signed.ok || !data.uploadUrl || !data.key) throw new Error(data.error ?? `Could not upload ${file.name}`);
      const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "content-type": file.type || "application/octet-stream" }, body: file });
      if (!put.ok) throw new Error(`Upload failed for ${file.name}`);
      uploaded.push({ name: file.name, key: data.key });
    }
    return uploaded;
  }

  async function csvFromSelection(): Promise<string> {
    if (csvFile) return csvFile.text();
    const audio = files.filter((file) => /\.(wav|mp3|flac|m4a|aac|ogg)$/i.test(file.name));
    if (audio.length === 0) throw new Error("Choose the audio files. A spreadsheet is optional.");
    const rows = [];
    for (const [index, file] of audio.entries()) {
      setProgress(`Reading tags ${index + 1} of ${audio.length}: ${file.name}`);
      const tags = await tagsFromAudioFile(file);
      rows.push({ fileName: file.name, ...tags });
    }
    return importCsvFromTags(rows);
  }

  async function run(dryRun: boolean) {
    setBusy(dryRun ? "check" : "import");
    setError(null);
    setReport(null);
    try {
      const csv = await csvFromSelection();
      const batchId = crypto.randomUUID();
      // A dry run only needs the file names; real imports upload the files first.
      const uploaded = dryRun
        ? files.map((file) => ({ name: file.name, key: `imports/${batchId}/${file.name}` }))
        : await uploadAll(batchId);
      setProgress("Creating drafts");
      const response = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ csv, files: uploaded, dryRun }),
      });
      const data = (await response.json()) as Report & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Import failed");
      setReport(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Import failed");
    } finally {
      setBusy(null);
      setProgress(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <FormField label="Audio files and covers" htmlFor="import-files">
        <input id="import-files" type="file" multiple accept="audio/*,image/jpeg,image/png,image/webp" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="block w-full rounded-input border border-line bg-raised p-2 text-soft file:mr-4 file:rounded-pill file:border-0 file:bg-accent file:px-4 file:py-2 file:font-medium file:text-on-accent" />
      </FormField>
      <FormField label="Or a whole folder" htmlFor="import-folder">
        <input
          id="import-folder"
          type="file"
          multiple
          {...({ webkitdirectory: "", directory: "" } as InputHTMLAttributes<HTMLInputElement>)}
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          className="block w-full rounded-input border border-line bg-raised p-2 text-soft file:mr-4 file:rounded-pill file:border-0 file:bg-accent file:px-4 file:py-2 file:font-medium file:text-on-accent"
        />
      </FormField>
      <p className="type-small text-soft">{files.length} files selected. Without a spreadsheet, the title and genre are read from each file. A song with no genre tag is listed as an error.</p>
      <FormField label="Spreadsheet (CSV, optional)" htmlFor="import-csv">
        <input id="import-csv" type="file" accept=".csv,text/csv" onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)} className="block w-full rounded-input border border-line bg-raised p-2 text-soft file:mr-4 file:rounded-pill file:border-0 file:bg-accent file:px-4 file:py-2 file:font-medium file:text-on-accent" />
      </FormField>

      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" size="lg" loading={busy === "check"} disabled={busy !== null} onClick={() => run(true)}>
          Check first
        </Button>
        <Button size="lg" loading={busy === "import"} disabled={busy !== null} onClick={() => run(false)}>
          Import as drafts
        </Button>
      </div>

      {progress ? <p role="status" className="text-soft">{progress}</p> : null}
      {error ? <p role="alert" className="rounded-card border border-error p-4 text-error">{error}</p> : null}

      {report ? (
        <section aria-labelledby="report-heading" className="flex flex-col gap-3">
          <h2 id="report-heading" className="type-h2">Report</h2>
          <p>
            <Badge tone="success">{report.created} ok</Badge>{" "}
            <Badge tone={report.failed > 0 ? "error" : "neutral"}>{report.failed} with errors</Badge>
          </p>
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {report.rows.map((row) => (
              <li key={row.row} className="p-3">
                <span className="text-soft">Row {row.row}:</span> {row.title || "(no title)"}{" "}
                {row.ok ? <Badge tone="success">ok</Badge> : <Badge tone="error">error</Badge>}
                {row.errors.length > 0 ? (
                  <ul className="mt-1 list-disc pl-6 text-error">
                    {row.errors.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
