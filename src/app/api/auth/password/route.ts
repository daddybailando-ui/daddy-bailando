import { authJson, authOk, openAuthClient, overLimit, readAuthBody } from "@/lib/auth/http";
import { authFieldErrors, newPasswordSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

/** Set a new password for the signed-in listener. The account comes from the session, never from the body. */
export async function POST(request: Request) {
  const { blocked, body } = await readAuthBody(request);
  if (blocked) return blocked;
  const parsed = newPasswordSchema.safeParse(body);
  if (!parsed.success) return authJson(authFieldErrors(parsed.error), 422);
  if (parsed.data.website) return authOk();

  const supabase = await openAuthClient();
  const { data, error: userError } = await supabase.auth.getUser();
  const user = data.user;
  if (userError || !user || user.email_confirmed_at === null) return authJson("forbidden", 401);
  if (await overLimit(`auth:password:${user.id}`, 5, 60 * 60_000)) return authJson("limited", 429);

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return authJson("invalid", 422);
  return authOk();
}
