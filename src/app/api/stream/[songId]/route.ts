import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { resolveStream } from "@/lib/player/stream";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { getSiteSettings } from "@/lib/settings";
import { signedDownloadUrl, storageConfigured } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

/** FR-PLAY-09: a signed address that expires after 10 minutes. The page asks again when needed. */
export async function GET(request: Request, context: { params: Promise<{ songId: string }> }) {
  // Generous for a queue that skips through songs, tight enough to stop scraping.
  if (await isRateLimited(`stream:${clientKey(request)}`, 120)) {
    return NextResponse.json({ error: "limited" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  }
  const { songId } = await context.params;
  const settings = await getSiteSettings();
  // Only look at the session when it can change the answer: nobody gets the full file otherwise.
  const signedIn = !settings.guestFullPlay && settings.memberFullPlay ? Boolean(await getSessionUser()) : false;
  const result = await resolveStream(songId, {
    db: getDb(),
    guestFullPlay: settings.guestFullPlay,
    signedIn,
    memberFullPlay: settings.memberFullPlay,
    storageConfigured: storageConfigured(),
    sign: (key, expiresInSeconds) => signedDownloadUrl(key, { expiresInSeconds }),
  });
  if (!result.ok) {
    return NextResponse.json({ error: "unavailable" }, { status: result.status, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(
    { url: result.url, format: result.format, preview: result.preview, expiresAt: result.expiresAt },
    { headers: { "Cache-Control": "no-store" } },
  );
}
