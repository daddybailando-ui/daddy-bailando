/**
 * Sends Carl and Laszlo a one-time email so they can set a password.
 * There is no admin sign-up page. Run this yourself after the new /admin pages
 * are deployed, and after Supabase allows the redirect address below.
 *
 * It does not run during a site build.
 *
 *   node --env-file=.env.local .\node_modules\tsx\dist\cli.mjs scripts\invite-admins.ts
 */
import { ADMIN_ACCOUNTS } from "../src/lib/admin/allowlist";
import { createSupabaseAdminClient } from "../src/lib/supabase/admin";
import { resolveSiteUrl } from "../src/lib/site-url";

const origin = resolveSiteUrl(process.env.SITE_URL);
const redirectTo = `${origin}/admin/auth/callback?next=/admin/set-password`;

async function main() {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    console.error("SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is missing.");
    process.exit(1);
  }

  for (const account of ADMIN_ACCOUNTS) {
    const invited = await admin.auth.admin.inviteUserByEmail(account.email, { redirectTo });
    if (!invited.error && invited.data.user) {
      const { error } = await admin.auth.admin.updateUserById(invited.data.user.id, {
        app_metadata: { ...invited.data.user.app_metadata, admin: true },
      });
      if (error) throw error;
      console.log(`Invited ${account.name} <${account.email}>`);
      continue;
    }

    const existing = await admin.auth.admin.generateLink({
      type: "recovery",
      email: account.email,
      options: { redirectTo },
    });
    if (existing.error || !existing.data.user) {
      throw new Error(invited.error?.message ?? existing.error?.message ?? `Could not invite ${account.email}`);
    }
    const { error } = await admin.auth.admin.updateUserById(existing.data.user.id, {
      app_metadata: { ...existing.data.user.app_metadata, admin: true },
    });
    if (error) throw error;
    const { error: mailError } = await admin.auth.resetPasswordForEmail(account.email, { redirectTo });
    if (mailError) throw mailError;
    console.log(`Already existed. Sent a password link to ${account.name} <${account.email}>`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
