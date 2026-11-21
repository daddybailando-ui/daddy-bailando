import { NextResponse, type NextRequest } from "next/server";
import { emailOtpType, emailTokenHash, pkceFlowId, signInConfirmPath, signInErrorPath } from "@/lib/auth/callback";
import { rememberListener } from "@/lib/auth/remember";
import { safeNextPath } from "@/lib/auth/next";
import { isSameOrigin } from "@/lib/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Email sign-in (FR-ACC-01). A mail program may open the link before the person does, so a
 * token in the address is not used until they press the button. A code from the older link
 * is exchanged at once, in the browser that asked for it.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const next = searchParams.get("next");
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const flowId = pkceFlowId(searchParams.get("sb_flow_id"));
    const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error) {
      await rememberListener(next);
      return NextResponse.redirect(`${origin}${safeNextPath(next)}`);
    }
    return NextResponse.redirect(`${origin}${signInErrorPath(next)}`);
  }

  const tokenHash = emailTokenHash(searchParams.get("token_hash"));
  const type = emailOtpType(searchParams.get("type"));
  if (tokenHash && type) {
    return NextResponse.redirect(`${origin}${signInConfirmPath(next, tokenHash, type)}`);
  }
  return NextResponse.redirect(`${origin}${signInErrorPath(next)}`);
}

export async function POST(request: NextRequest) {
  const { origin } = new URL(request.url);
  if (!isSameOrigin(request)) return new NextResponse(null, { status: 403 });
  const form = await request.formData();
  const next = String(form.get("next") ?? "");
  const tokenHash = emailTokenHash(String(form.get("token_hash") ?? ""));
  const type = emailOtpType(String(form.get("type") ?? ""));
  if (!tokenHash || !type) {
    return NextResponse.redirect(`${origin}${signInErrorPath(next)}`, 303);
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) return NextResponse.redirect(`${origin}${signInErrorPath(next)}`, 303);
  await rememberListener(next);
  return NextResponse.redirect(`${origin}${safeNextPath(next)}`, 303);
}
