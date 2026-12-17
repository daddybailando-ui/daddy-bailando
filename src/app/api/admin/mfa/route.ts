import { NextResponse } from "next/server";
import { z } from "zod";
import { isMarkedAdmin } from "@/lib/admin/auth";
import { adminJson, adminPostGate } from "@/lib/admin/request";
import { isRateLimited } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().regex(/^\d{6}$/),
  factorId: z.string().min(8).max(80),
});

/** Checks the authenticator code for an invited admin. Pages stay closed until this succeeds. */
export async function POST(request: Request) {
  const { blocked, body } = await adminPostGate(request, "mfa", 10);
  if (blocked) return blocked;

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return adminJson("code", 422);

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!isMarkedAdmin(data.user) || !data.user) return adminJson("forbidden", 401);
  if (await isRateLimited(`admin:mfa:user:${data.user.id}`, 5, 15 * 60_000)) return adminJson("limited", 429);

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  // `totp` lists verified factors only. The first scan is still unverified and lives in `all`.
  const factor = factors?.all.find((item) => item.id === parsed.data.factorId && item.factor_type === "totp");
  if (listError || !factor) return adminJson("setup", 400);

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (challengeError || !challenge) return adminJson("code", 401);

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId: factor.id,
    challengeId: challenge.id,
    code: parsed.data.code,
  });
  if (verifyError) return adminJson("code", 401);
  return NextResponse.json({ ok: true, next: "/admin" });
}
