import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { queueProcessing, setRightsDocument } from "@/lib/data/songs-admin";

const bodySchema = z.object({
  kind: z.enum(["audio", "cover", "rights"]),
  key: z.string().min(1).max(300),
});

/** Called by the browser after a direct upload finishes: records it and queues the worker job. */
export const POST = adminRoute<{ id: string }>("songs", async (request, { session, db }, params) => {
  const id = z.string().uuid().parse(params.id);
  const { kind, key } = bodySchema.parse(await request.json());
  // Keys must belong to this song so one song cannot point at another's files.
  const expectedPrefix =
    kind === "audio" ? `songs/${id}/` : kind === "cover" ? `covers-source/${id}.` : `rights/${id}.`;
  if (!key.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "Unexpected file key" }, { status: 400 });
  }
  if (kind === "rights") {
    await setRightsDocument(db, session, id, key);
    return NextResponse.json({ ok: true });
  }
  const job = await queueProcessing(db, session, id, kind, key);
  return NextResponse.json({ ok: true, jobId: job?.id ?? null });
});
