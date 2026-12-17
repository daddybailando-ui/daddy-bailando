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
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return adminJson("weak", 422);
  return NextResponse.json({ ok: true, next: "/admin" });
}
