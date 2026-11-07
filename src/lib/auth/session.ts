import { NextResponse } from "next/server";
import { getPathname, redirect } from "@/i18n/navigation";
import { getListener, identityFromUser } from "@/lib/auth/listener";
import type { AccountRow } from "@/lib/data/accounts";
import { createSupabaseServerClient, supabaseConfigured } from "@/lib/supabase/server";
import { safeNextPath } from "./next";

export type SessionUser = { id: string; email: string | null; name: string | null; avatarUrl: string | null };

/**
 * The signed-in user for this request, or null. This is the one session check the whole site uses:
 * it asks Supabase to verify the cookie, so a forged or expired cookie never counts. It does not
 * touch the database, which keeps it cheap enough for the stream route.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!supabaseConfigured()) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const identity = identityFromUser(data.user);
    return {
      id: data.user.id,
      email: data.user.email ?? null,
      name: identity?.name ?? null,
      avatarUrl: identity?.avatarUrl ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * For API routes: the session user, or a ready 401 answer. The browser shows the sign-in dialog
 * when it sees 401. Usage: `const auth = await requireSessionApi(); if (auth instanceof Response) return auth;`
 */
export async function requireSessionApi(): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (user) return user;
  return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
}

/**
 * For listener pages: the account, or a redirect to sign-in that returns to `returnTo` afterwards.
 * `returnTo` is a path without the language prefix, for example `/account/playlists`.
 */
export async function requireSession(locale: string, returnTo: string): Promise<AccountRow> {
  const account = await getListener(locale);
  if (account) return account;
  const next = safeNextPath(getPathname({ href: safeNextPath(returnTo, "/account"), locale }), "/account");
  redirect({ href: { pathname: "/signin", query: { next } }, locale });
  // `redirect` never returns; this keeps the return type honest.
  throw new Error("unreachable");
}
