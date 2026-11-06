import { redirect } from "next/navigation";
import { createSupabaseServerClient, supabaseConfigured } from "@/lib/supabase/server";

/** Carl = owner (everything), David = editor (songs, imports, page texts, no payments), Laszlo = ops. */
export type AdminRole = "owner" | "editor" | "ops";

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

/**
 * ADMIN_ALLOWED_EMAILS lists approved Google accounts, optionally with a role:
 * `carl@x.com=owner,david@x.com=editor,laszlo@x.com=ops`. Without a role the least-privileged
 * editor role applies... except the first entry, which is treated as the owner.
 */
export function parseAllowedAdmins(raw: string | undefined): Map<string, AdminRole> {
  const result = new Map<string, AdminRole>();
  const entries = (raw ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  entries.forEach((entry, index) => {
    const [emailPart, rolePart] = entry.split("=");
    const email = (emailPart ?? "").trim().toLowerCase();
    if (!email) return;
    const role: AdminRole =
      rolePart === "owner" || rolePart === "editor" || rolePart === "ops"
        ? rolePart
        : index === 0
          ? "owner"
          : "editor";
    result.set(email, role);
  });
  return result;
}

export type AdminState =
  | { status: "ok"; session: AdminSession }
  | { status: "signed_out" }
  | { status: "forbidden"; email: string }
  | { status: "mfa_required"; email: string; hasFactor: boolean };

/** Local development without Supabase: ADMIN_DEV_BYPASS=1 signs in as owner. Never in production. */
function devBypass(): AdminSession | null {
  if (process.env.NODE_ENV !== "production" && process.env.ADMIN_DEV_BYPASS === "1") {
    return { email: "dev@localhost", role: "owner" };
  }
  return null;
}

/** Admin sign-in: approved Google account plus two-step verification (MFA aal2). */
export async function getAdminState(): Promise<AdminState> {
  const bypass = devBypass();
  if (bypass) return { status: "ok", session: bypass };
  if (!supabaseConfigured()) return { status: "signed_out" };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase();
  if (!email) return { status: "signed_out" };

  const role = parseAllowedAdmins(process.env.ADMIN_ALLOWED_EMAILS).get(email);
  if (!role) return { status: "forbidden", email };

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") {
    return { status: "mfa_required", email, hasFactor: aal?.nextLevel === "aal2" };
  }
  return { status: "ok", session: { email, role } };
}

/** Server-component guard. Redirects to sign-in or MFA, or to the dashboard when not permitted. */
export async function requireAdmin(permission?: Permission): Promise<AdminSession> {
  const state = await getAdminState();
  if (state.status === "signed_out") redirect("/admin/login");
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
