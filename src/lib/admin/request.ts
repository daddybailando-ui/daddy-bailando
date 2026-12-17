import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { supabaseConfigured } from "@/lib/supabase/server";

const WINDOW_MS = 15 * 60_000;

export function adminJson(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

/** Same-site JSON, a working auth service, and a per-address attempt limit. */
export async function adminPostGate(
  request: Request,
  bucket: string,
  limit: number,
): Promise<{ blocked: NextResponse | null; body: unknown }> {
  if (!isSameOrigin(request)) return { blocked: adminJson("forbidden", 403), body: null };
  if (!supabaseConfigured()) return { blocked: adminJson("unavailable", 503), body: null };
  if (await isRateLimited(`admin:${bucket}:ip:${clientKey(request)}`, limit, WINDOW_MS)) {
    return { blocked: adminJson("limited", 429), body: null };
  }
  try {
    return { blocked: null, body: await request.json() };
  } catch {
    return { blocked: adminJson("invalid", 400), body: null };
  }
}
