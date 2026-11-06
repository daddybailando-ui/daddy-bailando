import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { runImport } from "@/lib/import/bulk-import";
import { revalidateSongPages } from "@/lib/revalidate";

const bodySchema = z.object({
  csv: z.string().min(1).max(2_000_000),
  files: z.array(z.object({ name: z.string().max(200), key: z.string().max(300) })).max(1000),
  dryRun: z.boolean().default(false),
});

export const POST = adminRoute<Record<string, never>>("imports", async (request, { session, db }) => {
  const { csv, files, dryRun } = bodySchema.parse(await request.json());
  // Only files uploaded through the import flow may be referenced.
  if (files.some((file) => !file.key.startsWith("imports/"))) {
    return NextResponse.json({ error: "Unexpected file key" }, { status: 400 });
  }
  const report = await runImport(db, session, csv, files, { dryRun });
  if (!dryRun) revalidateSongPages();
  return NextResponse.json(report);
});
