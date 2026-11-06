import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { keys, signedUploadUrl, storageConfigured } from "@/lib/storage/r2";

const bodySchema = z.object({
  kind: z.enum(["audio", "cover", "rights", "import", "press"]),
  /** Song id for audio, cover and rights; batch id for imports. */
  ownerId: z.string().min(1).max(80),
  filename: z.string().min(1).max(200),
  contentType: z.string().min(1).max(100),
});

const ALLOWED: Record<string, RegExp> = {
  audio: /^audio\/(mpeg|mp3|wav|x-wav|wave|flac|x-flac|mp4|x-m4a|aac|ogg)$/,
  cover: /^image\/(jpeg|png|webp)$/,
  rights: /^(application\/pdf|image\/(jpeg|png))$/,
  import: /^(audio\/.+|image\/(jpeg|png|webp))$/,
  press: /^(image\/.+|application\/pdf|application\/zip)$/,
};

function extension(filename: string): string {
  const match = /\.([A-Za-z0-9]{1,6})$/.exec(filename);
  return (match?.[1] ?? "bin").toLowerCase();
}

/** FR-ADM-02: files go straight from the browser to storage through a short-lived signed address. */
export const POST = adminRoute<Record<string, never>>("songs", async (request) => {
  if (!storageConfigured()) {
    return NextResponse.json({ error: "Storage is not configured" }, { status: 503 });
  }
  const body = bodySchema.parse(await request.json());
  if (!ALLOWED[body.kind]?.test(body.contentType)) {
    return NextResponse.json({ error: "This file type is not allowed" }, { status: 415 });
  }
  const ext = extension(body.filename);
  let key: string;
  switch (body.kind) {
    case "audio":
      key = keys.original(body.ownerId, ext);
      break;
    case "cover":
      key = keys.coverSource(body.ownerId, ext);
      break;
    case "rights":
      key = keys.rightsDocument(body.ownerId, ext);
      break;
    case "press":
      key = `press-source/${randomUUID()}.${ext}`;
      break;
    default:
      key = `imports/${body.ownerId}/${body.filename.replace(/[^A-Za-z0-9._-]/g, "_")}`;
  }
  const uploadUrl = await signedUploadUrl("private", key, body.contentType);
  return NextResponse.json({ uploadUrl, key });
});
