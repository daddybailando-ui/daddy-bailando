import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRole, safeAdminNext } from "@/lib/admin/allowlist";
import { adminJson, adminPostGate } from "@/lib/admin/request";
import { emailOtpType } from "@/lib/auth/callback";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().min(8).max(2048).optional(),
  tokenHash: z.string().min(16).max(512).optional(),
  type: z.string().max(32).optional(),
  next: z.string().max(500).optional(),
});

/**
 * Turns an invitation or password-reset link into a session.
 * An address that is not Carl or Laszlo is signed straight back out.
 */
export async function POST(request: Request) {
  const { blocked, body } = await adminPostGate(request, "exchange", 10);
  if (blocked) return blocked;

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return adminJson("callback", 400);
  const next = safeAdminNext(parsed.data.next);
  const supabase = await createSupabaseServerClient();

  if (parsed.data.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(parsed.data.code);
    if (error) return adminJson("callback", 400);
  } else {
    const type = emailOtpType(parsed.data.type ?? null);
    if (!parsed.data.tokenHash || !type) return adminJson("callback", 400);
    const { error } = await supabase.auth.verifyOtp({ token_hash: parsed.data.tokenHash, type });
    if (error) return adminJson("callback", 400);
  }

  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase() ?? "";
  if (!adminRole(email)) {
    await supabase.auth.signOut();
    return adminJson("forbidden", 403);
  }
  return NextResponse.json({ ok: true, next });
}
