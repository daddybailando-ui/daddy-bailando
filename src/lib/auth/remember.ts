import { upsertAccount } from "@/lib/data/accounts";
import { getDb } from "@/lib/db/client";
import { safeNextPath } from "./next";
import { localeOf } from "./callback";
import { identityFromUser } from "./listener";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Saves the listener after a successful sign-in (FR-ACC-01, FR-ACC-07). Admin sessions are not listener accounts. */
export async function rememberListener(nextRaw: string | null): Promise<void> {
  const next = safeNextPath(nextRaw);
  if (next === "/admin" || next.startsWith("/admin/")) return;
  const db = getDb();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const identity = data.user ? identityFromUser(data.user) : null;
  if (db && identity) await upsertAccount(db, identity, localeOf(next));
}
