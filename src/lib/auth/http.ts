import { NextResponse } from "next/server";
import { adminRole } from "@/lib/admin/allowlist";
import { rememberListener } from "@/lib/auth/remember";
import { safeNextPath } from "@/lib/auth/next";
import { signInErrorPath } from "@/lib/auth/callback";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { createSupabaseServerClient, supabaseConfigured } from "@/lib/supabase/server";
import type { AuthFailure } from "@/lib/validation/auth";

export function authJson(error: AuthFailure, status: number) {
  return NextResponse.json({ error }, { status });
}

export function authOk(body: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: true, ...body });
}

/** Same-site JSON only. A filled honeypot is treated as success by the caller and is not processed. */
export async function readAuthBody(request: Request): Promise<{ blocked: NextResponse | null; body: unknown }> {
  if (!isSameOrigin(request)) return { blocked: authJson("forbidden", 403), body: null };
  if (!supabaseConfigured()) return { blocked: authJson("unavailable", 503), body: null };
  if (await isRateLimited(`auth:ip:${clientKey(request)}`, 30, 15 * 60_000)) {
    return { blocked: authJson("limited", 429), body: null };
  }
  try {
    return { blocked: null, body: await request.json() };
  } catch {
    return { blocked: authJson("invalid", 400), body: null };
  }
}

export async function overLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  return isRateLimited(key, limit, windowMs);
}

/** Supabase's own mail and password errors, reduced to a code. The message is not returned. */
export function authErrorCode(error: { code?: string; message?: string } | null): AuthFailure {
  const detail = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  if (detail.includes("email_not_confirmed") || detail.includes("not confirmed")) return "unverified";
  if (detail.includes("rate") || detail.includes("too many")) return "limited";
  if (detail.includes("weak") || detail.includes("pwned") || detail.includes("password")) return "invalid";
  if (detail.includes("already") || detail.includes("registered") || detail.includes("exists")) return "invalid";
  return "credentials";
}

export function alreadyRegistered(error: { message?: string; code?: string } | null): boolean {
  const detail = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  return detail.includes("already") || detail.includes("registered") || detail.includes("exists");
}

export async function openAuthClient() {
  return createSupabaseServerClient();
}

export async function finishAuth(nextRaw: string | null): Promise<string> {
  const next = safeNextPath(nextRaw);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) console.error("[auth] Could not clear unverified session", signOutError.code);
    return signInErrorPath(next);
  }

  if (adminRole(data.user.email)) {
    const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError || aal?.currentLevel !== "aal2") {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) console.error("[auth] Could not clear admin session without aal2", signOutError.code);
      return "/admin/login";
    }
  }

  await rememberListener(next);
  return next;
}
