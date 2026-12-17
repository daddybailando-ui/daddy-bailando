export type AdminRole = "owner" | "editor" | "ops";

/**
 * Admin accounts. A new admin means a code change, not an environment variable.
 * All are owners, so each can upload, edit and delete songs and albums.
 * daddybailando@gmail.com stays until the owner finishes testing and asks to remove it.
 */
export const ADMIN_ACCOUNTS: ReadonlyArray<{ email: string; role: AdminRole; name: string }> = [
  { email: "music@daddybailando.de", role: "owner", name: "Carl" },
  { email: "mkl@etik.com", role: "owner", name: "Laszlo" },
  { email: "daddybailando@gmail.com", role: "owner", name: "Daddy Bailando" },
];

const BY_EMAIL = new Map(ADMIN_ACCOUNTS.map((account) => [account.email, account.role]));

export function adminRole(email: string | null | undefined): AdminRole | null {
  if (!email) return null;
  return BY_EMAIL.get(email.trim().toLowerCase()) ?? null;
}

/** Where an admin email link may land. Anything else goes to the password page. */
export function safeAdminNext(raw: string | null | undefined): "/admin" | "/admin/mfa" | "/admin/set-password" {
  if (raw === "/admin" || raw === "/admin/mfa" || raw === "/admin/set-password") return raw;
  return "/admin/set-password";
}
