import {
  authErrorCode,
  authJson,
  authOk,
  openAuthClient,
  overLimit,
  readAuthBody,
} from "@/lib/auth/http";
import { safeNextPath } from "@/lib/auth/next";
import { publicOrigin } from "@/lib/site-url";
import { emailOnlySchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

/** Send another signup code. One a minute, five an hour, and the same answer if the address is unknown. */
export async function POST(request: Request) {
  const { blocked, body } = await readAuthBody(request);
  if (blocked) return blocked;
  const parsed = emailOnlySchema.safeParse(body);
  if (!parsed.success) return authJson("invalid", 422);
  if (parsed.data.website) return authOk();

  const email = parsed.data.email;
  if (await overLimit(`auth:mail-hour:${email}`, 5, 60 * 60_000)) return authJson("limited", 429);
  if (await overLimit(`auth:mail:${email}`, 1, 60_000)) return authJson("cooldown", 429);

  const origin = new URL(request.url).origin;
  const next = safeNextPath(parsed.data.next);
  const supabase = await openAuthClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}` },
  });
  if (error) {
    const code = authErrorCode(error);
    if (code === "limited") return authJson("limited", 429);
    return authJson("unavailable", 503);
  }
  return authOk();
}
