import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { updateSession } from "./lib/supabase/session";

/** Supabase email links use this shape. A link that opens the site root still reaches the callback. */
const AUTH_CODE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const intlMiddleware = createMiddleware(routing);

/** Listener pages that depend on the sign-in state (with or without a language prefix). */
const ACCOUNT_PAGE = /^(?:\/(?:de|es|fr))?\/(?:account|signin|stations|reset-password)(?:\/|$)/;

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const code = request.nextUrl.searchParams.get("code");
  // The sign-in return must be the first thing that reads the one-time code. Refreshing the
  // session here can clear the cookie that code belongs to, and the link then looks expired.
  // Admin invitation links stay on the admin page. The public customer callback is separate.
  if (pathname.startsWith("/auth/callback") || pathname.startsWith("/auth/confirm") || pathname.startsWith("/admin/auth/callback")) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  if (code && AUTH_CODE.test(code) && !pathname.startsWith("/auth/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    if (!url.searchParams.has("next")) url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  // Admin and the rest of auth are not localized: refresh the Supabase session and keep them out of search.
  if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/auth/")) {
    const response = await updateSession(request);
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  // Account pages are localized and also need a fresh session (FR-ACC-09), and stay out of search.
  if (ACCOUNT_PAGE.test(pathname)) {
    const session = await updateSession(request);
    const response = intlMiddleware(request);
    for (const cookie of session.cookies.getAll()) response.cookies.set(cookie);
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  return intlMiddleware(request);
}

export const config = {
  // Everything except api, short links, downloads, Next internals and files with an extension.
  matcher: ["/((?!api|s/|download|_next|_vercel|.*\\..*).*)"],
};
