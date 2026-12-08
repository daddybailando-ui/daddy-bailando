import {
  authErrorCode,
  authJson,
  authOk,
  alreadyRegistered,
  finishAuth,
  openAuthClient,
  overLimit,
  readAuthBody,
} from "@/lib/auth/http";
import { safeNextPath } from "@/lib/auth/next";
import { publicOrigin } from "@/lib/site-url";
import { authFieldErrors, signUpSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

/**
 * Create a password account (FR-ACC-01). Supabase hashes the password and emails a one-time code.
 * An address that already exists gets the same answer, so the form does not reveal who is registered.
 */
export async function POST(request: Request) {
  const { blocked, body } = await readAuthBody(request);
  if (blocked) return blocked;
  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) return authJson(authFieldErrors(parsed.error), 422);
  if (parsed.data.website) return authOk({ verify: true });

  const email = parsed.data.email;
  if (await overLimit(`auth:signup:${email}`, 5, 60 * 60_000)) return authJson("limited", 429);
  const mailLimited = await overLimit(`auth:mail:${email}`, 1, 60_000);
  if (mailLimited) return authJson("cooldown", 429);

  const origin = new URL(request.url).origin;
  const next = safeNextPath(parsed.data.next);
  const supabase = await openAuthClient();
  const { error } = await supabase.auth.signUp({
    email,
    password: parsed.data.password,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}` },
  });
  if (error && !alreadyRegistered(error)) {
    const code = authErrorCode(error);
    if (code === "limited") return authJson("limited", 429);
    if (code === "invalid") return authJson("invalid", 422);
    return authJson("unavailable", 400);
  }
  return authOk({ verify: true });
}
