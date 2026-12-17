import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRole } from "@/lib/admin/allowlist";
import { isMarkedAdmin } from "@/lib/admin/auth";
import { adminJson, adminPostGate } from "@/lib/admin/request";
import { isRateLimited } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(72),
  website: z.string().max(200).optional().default(""),
});

const WINDOW_MS = 15 * 60_000;

/** Email and password for an invited admin. No account is created here. */
export async function POST(request: Request) {
  const { blocked, body } = await adminPostGate(request, "login", 10);
  if (blocked) return blocked;

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return adminJson("invalid", 422);
  if (parsed.data.website) return adminJson("credentials", 401);

  const email = parsed.data.email;
  if (await isRateLimited(`admin:login:email:${email}`, 5, WINDOW_MS)) return adminJson("limited", 429);
  // A customer address never reaches Supabase from this form, so it cannot open a shop session.
  if (!adminRole(email)) return adminJson("credentials", 401);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) {
    const detail = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
    if (detail.includes("rate") || detail.includes("too many")) return adminJson("limited", 429);
    return adminJson("credentials", 401);
  }

  const { data } = await supabase.auth.getUser();
  if (!isMarkedAdmin(data.user) || data.user?.email?.toLowerCase() !== email) {
    await supabase.auth.signOut();
    return adminJson("notReady", 403);
  }
  return NextResponse.json({ ok: true, next: "/admin" });
}
