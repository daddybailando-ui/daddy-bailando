import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { retryFailedMasterJob } from "@/lib/data/songs-admin";
import { revalidateSongPages } from "@/lib/revalidate";

export const POST = adminRoute<{ id: string }>("songs", async (_request, { session, db }, params) => {
  const id = z.string().uuid().parse(params.id);
  const result = await retryFailedMasterJob(db, session, id);
  if (!result.ok) {
    const status = result.reason === "not_found" ? 404 : 409;
    return NextResponse.json({ error: result.reason }, { status });
  }
  revalidateSongPages(result.slug);
  return NextResponse.json({ ok: true, jobId: result.jobId });
});
