import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRole, safeAdminNext } from "@/lib/admin/allowlist";
import { adminJson, adminPostGate } from "@/lib/admin/request";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  next: z.string().max(500).optional(),
});

/** After the browser stores an invitation session, drop it unless the email is an admin. */
export async function POST(request: Request) {
  const { blocked, body } = await adminPostGate(request, "accept", 10);
  if (blocked) return blocked;
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return adminJson("callback", 400);

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase() ?? "";
  if (!adminRole(email)) {
    await supabase.auth.signOut();
    return adminJson("forbidden", 403);
  }
  return NextResponse.json({ ok: true, next: safeAdminNext(parsed.data.next) });
}
