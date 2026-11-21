import { getDb } from "@/lib/db/client";
import { getAccountByAuthId, upsertAccount, type AccountRow, type AuthIdentity } from "@/lib/data/accounts";
import { createSupabaseServerClient, supabaseConfigured } from "@/lib/supabase/server";

type UserMetadata = Record<string, unknown>;

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : null;
}

/** Only the three things we keep (FR-ACC-01): name, email and picture. */
export function identityFromUser(user: { id: string; email?: string | null; user_metadata?: UserMetadata }): AuthIdentity | null {
  if (!user.email) return null;
  const meta = user.user_metadata ?? {};
  return {
    authUserId: user.id,
    email: user.email,
    name: text(meta.full_name) ?? text(meta.name),
    avatarUrl: text(meta.avatar_url) ?? text(meta.picture),
  };
}

/** The signed-in listener for this request, or null (also null when sign-in is not set up yet). */
export async function getListener(locale = "en"): Promise<AccountRow | null> {
  const db = getDb();
  if (!db || !supabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  // An unverified password signup has no session in practice. If one appears, it still cannot
  // reach playlists, orders or the account page until the email code has been accepted.
  if (data.user.email_confirmed_at === null) return null;
  const existing = await getAccountByAuthId(db, data.user.id);
  if (existing) return existing;
  const identity = identityFromUser(data.user);
  return identity ? upsertAccount(db, identity, locale) : null;
}
