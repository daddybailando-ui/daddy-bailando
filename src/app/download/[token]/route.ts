import { NextResponse } from "next/server";
import { consumeDownload, orderForDownload } from "@/lib/data/orders";
import { getDb } from "@/lib/db/client";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { localePath } from "@/lib/seo";
import { looksLikeToken } from "@/lib/shop/tokens";
import { signedDownloadUrl, storageConfigured } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** Where a visitor lands when a link does not work: the order page if we know it, else a help page. */
async function problemRedirect(request: Request, token: string, reason: string): Promise<NextResponse> {
  const db = getDb();
  const order = db && looksLikeToken(token) ? await orderForDownload(db, token) : null;
  const path = order
    ? localePath(order.locale, `/orders/${order.orderToken}?problem=${reason}`)
    : `/orders/help?reason=${reason}`;
  return NextResponse.redirect(new URL(path, request.url), { status: 303, headers: noStore });
}

/**
 * Personal download link (FR-SHOP-09). The original is never exposed: after the link is checked and
 * one download is used up, the visitor is sent to a signed address that works for one minute.
 */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  if (await isRateLimited(`download:${clientKey(request)}`, 60)) {
    return NextResponse.json({ error: "limited" }, { status: 429, headers: noStore });
  }
  const { token } = await context.params;
  const db = getDb();
  if (!looksLikeToken(token) || !db) return problemRedirect(request, token, db ? "invalid" : "unavailable");
  // Check storage before using up a download, so a missing setup costs the buyer nothing.
  if (!storageConfigured()) return problemRedirect(request, token, "unavailable");

  let url: string | null = null;
  const result = await consumeDownload(db, token, async ({ key, filename }) => {
    try {
      url = await signedDownloadUrl(key, { expiresInSeconds: 60, downloadName: filename });
      return true;
    } catch (error) {
      console.error("[download] could not sign the address", error);
      return false;
    }
  });
  if (!result.ok) return problemRedirect(request, token, result.reason);
  if (!url) throw new Error("Download address was not prepared");
  return NextResponse.redirect(url, { status: 302, headers: noStore });
}
