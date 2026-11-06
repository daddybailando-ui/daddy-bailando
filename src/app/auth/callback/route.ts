import { NextResponse, type NextRequest } from "next/server";
import { identityFromUser } from "@/lib/auth/listener";
import { safeNextPath } from "@/lib/auth/next";
import { upsertAccount } from "@/lib/data/accounts";
import { getDb } from "@/lib/db/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function localeOf(path: string): string {
  const match = /^\/(de|es|fr)(?:\/|$)/.exec(path);
  return match?.[1] ?? "en";
}

/**
 * OAuth and email-link callback: exchanges the code for a session, saves the listener account
 * (and links guest orders with the same email, FR-ACC-07), then returns to `next`.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const admin = next === "/admin" || next.startsWith("/admin/");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (!admin) {
        const db = getDb();
        const { data } = await supabase.auth.getUser();
        const identity = data.user ? identityFromUser(data.user) : null;
        if (db && identity) await upsertAccount(db, identity, localeOf(next));
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }
  const failed = admin ? "/admin/login?error=callback" : `${localeOf(next) === "en" ? "" : `/${localeOf(next)}`}/signin?error=callback`;
  return NextResponse.redirect(`${origin}${failed}`);
}
