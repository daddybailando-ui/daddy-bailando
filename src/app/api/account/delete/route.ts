import { NextResponse } from "next/server";
import { getListener } from "@/lib/auth/listener";
import { deleteAccount } from "@/lib/data/accounts";
import { getDb } from "@/lib/db/client";
import { isSameOrigin } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Deletes the signed-in listener's account (FR-ACC-08). The account id comes from the session,
 * never from the request. Orders stay for accounting but are unlinked.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const db = getDb();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  const account = await getListener();
  if (!account) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (account.role !== "listener") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const supabaseAdmin = createSupabaseAdminClient();
  if (!supabaseAdmin) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  // Remove the sign-in first so a failure leaves the account intact and the person can retry.
  if (account.authUserId) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(account.authUserId);
    if (error) return NextResponse.json({ error: "failed" }, { status: 502 });
  }
  await deleteAccount(db, account.id);

  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
