import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { getAccountByAuthId } from "@/lib/data/accounts";
import { canPlayFull, logStreamDecision, type PlayEntitlement } from "@/lib/player/entitlement";
import { resolveStream } from "@/lib/player/stream";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { signedDownloadUrl, storageConfigured } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

/** FR-PLAY-09: a signed address that expires after 10 minutes. The page asks again when needed. */
export async function GET(request: Request, context: { params: Promise<{ songId: string }> }) {
  // Generous for a queue that skips through songs, tight enough to stop scraping.
  if (await isRateLimited(`stream:${clientKey(request)}`, 120)) {
    return NextResponse.json({ error: "limited" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  }
  const { songId } = await context.params;
  const db = getDb();
  const user = db ? await getSessionUser() : null;
  let actor = "guest";
  let entitlement: PlayEntitlement = { allowed: false, reason: "none" };
  if (db && user) {
    const account = await getAccountByAuthId(db, user.id);
    actor = account?.id ?? `auth:${user.id}`;
    entitlement = await canPlayFull(db, {
      accountId: account?.id ?? null,
      email: account?.email ?? user.email,
      trackId: songId,
    });
  }
  const result = await resolveStream(songId, {
    db,
    mayHearFull: entitlement.allowed,
    storageConfigured: storageConfigured(),
    sign: (key, expiresInSeconds) => signedDownloadUrl(key, { expiresInSeconds }),
  });
  if (db && result.ok) {
    await logStreamDecision(db, {
      actor,
      songId,
      granted: !result.preview,
      reason: entitlement.reason,
    });
  }
  if (!result.ok) {
    return NextResponse.json({ error: "unavailable" }, { status: result.status, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(
    { url: result.url, format: result.format, preview: result.preview, expiresAt: result.expiresAt },
    { headers: { "Cache-Control": "no-store" } },
  );
}
