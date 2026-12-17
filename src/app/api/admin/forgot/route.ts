import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRole } from "@/lib/admin/allowlist";
import { adminPostGate } from "@/lib/admin/request";
import { isRateLimited } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  website: z.string().max(200).optional().default(""),
});

/**
 * Password email for an admin address. The answer is the same when the address is not an admin,
 * so the form does not reveal who is on the list.
 */
export async function POST(request: Request) {
  const { blocked, body } = await adminPostGate(request, "forgot", 10);
  if (blocked) return blocked;

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success || parsed.data.website) return NextResponse.json({ ok: true });

  const email = parsed.data.email;
  const quiet =
    !adminRole(email) ||
    (await isRateLimited(`admin:forgot:email:${email}`, 3, 60 * 60_000));
  if (!quiet) {
    const origin = new URL(request.url).origin;
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/admin/auth/callback?next=/admin/set-password`,
    });
  }
  return NextResponse.json({ ok: true });
}
