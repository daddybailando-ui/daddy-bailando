import { authErrorCode, authJson, authOk, finishAuth, openAuthClient, overLimit, readAuthBody } from "@/lib/auth/http";
import { signInSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

/** Password sign-in (FR-ACC-01). An unconfirmed address gets no session. */
export async function POST(request: Request) {
  const { blocked, body } = await readAuthBody(request);
  if (blocked) return blocked;
  const parsed = signInSchema.safeParse(body);
  if (!parsed.success) return authJson("invalid", 422);
  if (parsed.data.website) return authJson("credentials", 401);

  const email = parsed.data.email;
  if (await overLimit(`auth:signin:${email}`, 8, 15 * 60_000)) return authJson("limited", 429);

  const supabase = await openAuthClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) {
    const code = authErrorCode(error);
    if (code === "unverified") return authJson("unverified", 401);
    if (code === "limited") return authJson("limited", 429);
    return authJson("credentials", 401);
  }
  const next = await finishAuth(parsed.data.next);
  return authOk({ next });
}
