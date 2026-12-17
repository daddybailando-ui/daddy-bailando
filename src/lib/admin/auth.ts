import { redirect } from "next/navigation";
import { adminRole, type AdminRole } from "@/lib/admin/allowlist";
import { createSupabaseServerClient, supabaseConfigured } from "@/lib/supabase/server";

export type { AdminRole };

/** Carl, Laszlo, and the testing Gmail account are the admins. All are owners. */

export type Permission =
  | "songs"
  | "imports"
  | "pages"
  | "collections"
  | "orders"
  | "requests"
  | "messages"
  | "settings"
  | "plans"
  | "audit"
  | "dashboard";

const PERMISSIONS: Record<AdminRole, ReadonlyArray<Permission> | "all"> = {
  owner: "all",
  editor: ["songs", "imports", "pages", "collections"],
  ops: ["settings", "audit"],
};

export function can(role: AdminRole, permission: Permission): boolean {
  const allowed = PERMISSIONS[role];
  return allowed === "all" || allowed.includes(permission);
}

export type AdminSession = { email: string; role: AdminRole };

type AuthUser = {
  email?: string | null;
  app_metadata?: Record<string, unknown>;
};

/** True when this Supabase user was marked as an admin by the invitation script. */
export function isMarkedAdmin(user: AuthUser | null | undefined): boolean {
  return user?.app_metadata?.admin === true && adminRole(user.email) !== null;
}

export type AdminState =
  | { status: "ok"; session: AdminSession }
  | { status: "signed_out" }
  | { status: "forbidden"; email: string }
  | { status: "mfa_required"; email: string; hasFactor: boolean };

/**
 * Local development only. Set ADMIN_DEV_BYPASS=1 to open /admin without a password.
 * Leave it empty before launch. Production never honours it.
 */
function devBypass(): AdminSession | null {
  if (process.env.NODE_ENV === "production") return null;
  if (process.env.ADMIN_DEV_BYPASS !== "1") return null;
  return { email: "dev@localhost", role: "owner" };
}

/**
 * Signed-in person, before the authenticator step is required.
 * Password setup uses this. Admin pages use getAdminState, which still demands the authenticator.
 */
export async function getAdminCandidate(): Promise<
  AdminState | { status: "unmarked"; email: string }
> {
  const bypass = devBypass();
  if (bypass) return { status: "ok", session: bypass };
  if (!supabaseConfigured()) return { status: "signed_out" };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase() ?? "";
  const role = adminRole(email);
  if (!data.user || !email) return { status: "signed_out" };
  if (!role) return { status: "forbidden", email };
  if (!isMarkedAdmin(data.user)) return { status: "unmarked", email };

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") {
    return { status: "mfa_required", email, hasFactor: aal?.nextLevel === "aal2" };
  }
  return { status: "ok", session: { email, role } };
}

/** Email is on the admin list and has a Supabase session. The authenticator may still be unfinished. */
export async function getAllowlistedEmail(): Promise<string | null> {
  if (devBypass()) return "dev@localhost";
  if (!supabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase() ?? "";
  return adminRole(email) ? email : null;
}

/** Admin sign-in: allowlisted account, invitation flag, and a finished authenticator step. */
export async function getAdminState(): Promise<AdminState> {
  const candidate = await getAdminCandidate();
  if (candidate.status === "unmarked") return { status: "forbidden", email: candidate.email };
  return candidate;
}

/** Server-component guard. Redirects to sign-in or MFA, or to the dashboard when not permitted. */
export async function requireAdmin(permission?: Permission): Promise<AdminSession> {
  const state = await getAdminCandidate();
  if (state.status === "signed_out") redirect("/admin/login");
  if (state.status === "unmarked") redirect("/admin/login?error=not_ready");
  if (state.status === "forbidden") redirect("/admin/login?error=forbidden");
  if (state.status === "mfa_required") redirect("/admin/mfa");
  if (permission && !can(state.session.role, permission)) redirect("/admin?denied=1");
  return state.session;
}

/** Route-handler guard: returns the session or null (caller answers 401 or 403). */
export async function getAdminSessionOrNull(permission?: Permission): Promise<AdminSession | null> {
  const state = await getAdminState();
  if (state.status !== "ok") return null;
  if (permission && !can(state.session.role, permission)) return null;
  return state.session;
}
