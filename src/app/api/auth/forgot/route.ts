import { authOk, openAuthClient, overLimit, readAuthBody } from "@/lib/auth/http";
import { safeNextPath } from "@/lib/auth/next";
import { publicOrigin } from "@/lib/site-url";
import { forgotPasswordSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

/**
 * Password reset (FR-ACC-01). The answer is the same whether or not the address has an account.
 * The link returns to this browser, which holds the sign-in cookie the link belongs to.
 */
export async function POST(request: Request) {
  const { blocked, body } = await readAuthBody(request);
  if (blocked) return blocked;
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) return authOk();
  if (parsed.data.website) return authOk();

  const email = parsed.data.email;
  const quiet =
    (await overLimit(`auth:forgot:${email}`, 3, 60 * 60_000)) ||
    (await overLimit(`auth:mail:${email}`, 1, 60_000));
  if (!quiet) {
    const origin = new URL(request.url).origin;
    const next = safeNextPath(parsed.data.next, "/reset-password");
    const supabase = await openAuthClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    });
  }
  return authOk();
}
