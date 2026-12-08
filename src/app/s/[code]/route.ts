import { NextResponse } from "next/server";
import { parseShortLinkSource, resolveShortLink } from "@/lib/data/short-links";
import { serverEvent } from "@/lib/analytics-server";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { resolveSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

/**
 * Short link (PRD section 8): answers 302 to the song page and records a visit with its source
 * (qr, radio, youtube or other, from `?src=`). An unknown code goes to the library.
 */
export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  const url = new URL(request.url);
  const origin = process.env.SITE_URL?.replace(/\/$/, "") ?? url.origin;

  const source = parseShortLinkSource(url.searchParams.get("src"));
  const slug = await isRateLimited(`short:${clientKey(request)}`, 120)
    ? null
    : await resolveShortLink(code, source);
  if (slug) {
    serverEvent(request, source === "qr" ? "qr_scan" : "short_link_opened", { source });
  }

  const target = slug ? `${origin}/songs/${encodeURIComponent(slug)}` : `${origin}/songs`;
  return NextResponse.redirect(target, 302);
}
