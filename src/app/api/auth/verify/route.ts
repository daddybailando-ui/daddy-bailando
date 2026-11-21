import { authJson, authOk, finishAuth, openAuthClient, overLimit, readAuthBody } from "@/lib/auth/http";
import { verifyCodeSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

/**
 * Check the one-time email code (FR-ACC-01). Supabase stores it hashed, expires it, and refuses a second use.
 * Five wrong tries in fifteen minutes stops the address.
 */
export async function POST(request: Request) {
  const { blocked, body } = await readAuthBody(request);
  if (blocked) return blocked;
  const parsed = verifyCodeSchema.safeParse(body);
  if (!parsed.success) return authJson("code", 422);
  if (parsed.data.website) return authJson("code", 401);

  const email = parsed.data.email;
  if (await overLimit(`auth:otp:${email}`, 5, 15 * 60_000)) return authJson("limited", 429);

  const supabase = await openAuthClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: parsed.data.code, type: "email" });
  if (error) return authJson("code", 401);
  const next = await finishAuth(parsed.data.next);
  return authOk({ next });
}
