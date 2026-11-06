import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { recordPlay } from "@/lib/player/stream";
import { clientKey, isRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  songId: z.string().max(64),
  sessionId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  seconds: z.number().min(1).max(36000),
  source: z.enum(["library", "song", "home", "search", "queue", "short_link", "other"]).optional(),
});

/** FR-PLAY-07 and FR-PLAY-17: stores one counted play. Anonymous, no personal data. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 422 });
  // At most 30 counted-play reports per session and 120 per address each minute.
  if (
    await isRateLimited(`play:${parsed.data.sessionId}`, 30) ||
    await isRateLimited(`play-ip:${clientKey(request)}`, 120)
  ) {
    return NextResponse.json({ error: "limited" }, { status: 429 });
  }

  const db = getDb();
  if (!db) return new NextResponse(null, { status: 204 });
  try {
    await recordPlay(db, { ...parsed.data, source: parsed.data.source ?? null });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  return new NextResponse(null, { status: 204 });
}
