import { NextResponse } from "next/server";
import { z } from "zod";
import { getAllowlistedEmail } from "@/lib/admin/auth";
import { adminJson, adminPostGate } from "@/lib/admin/request";
import { isRateLimited } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    password: z.string().min(8).max(72),
    confirmPassword: z.string().max(72),
    code: z.union([z.string().regex(/^\d{6}$/), z.literal("")]).optional(),
    website: z.string().max(200).optional().default(""),
  })
  .refine((value) => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "mismatch" });

/** Sets the password for the admin who opened the invitation or reset link. */
export async function POST(request: Request) {
  const { blocked, body } = await adminPostGate(request, "password", 10);
  if (blocked) return blocked;

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    const mismatch = parsed.error.issues.some((issue) => issue.message === "mismatch");
    const tooShort = parsed.error.issues.some((issue) => issue.code === "too_small");
    return adminJson(mismatch ? "mismatch" : tooShort ? "short" : "weak", 422);
  }
  if (parsed.data.website) return adminJson("weak", 422);

  const email = await getAllowlistedEmail();
  if (!email || email === "dev@localhost") return adminJson("forbidden", 401);
  if (parsed.data.password.toLowerCase() === email) return adminJson("weak", 422);
  if (await isRateLimited(`admin:password:email:${email}`, 5, 60 * 60_000)) return adminJson("limited", 429);

  const supabase = await createSupabaseServerClient();
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const needsCode = aal?.currentLevel !== "aal2" && aal?.nextLevel === "aal2";
  if (needsCode) {
    if (!parsed.data.code) return adminJson("mfa", 401);
    if (await isRateLimited(`admin:password-mfa:${email}`, 5, 15 * 60_000)) return adminJson("limited", 429);
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((item) => item.status === "verified");
    if (listError || !factor) return adminJson("mfa", 401);
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
    if (challengeError || !challenge) return adminJson("code", 401);
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: factor.id,
      challengeId: challenge.id,
      code: parsed.data.code,
    });
    if (verifyError) return adminJson("code", 401);
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const detail = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
    console.error("[admin password]", error.code, error.message);
    if (detail.includes("aal") || detail.includes("mfa") || detail.includes("authenticator")) return adminJson("mfa", 401);
    return adminJson("weak", 422);
  }
  return NextResponse.json({ ok: true, next: "/admin" });
}
