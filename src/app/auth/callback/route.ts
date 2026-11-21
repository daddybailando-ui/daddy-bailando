import { NextResponse, type NextRequest } from "next/server";
import { pkceFlowId, signInErrorPath } from "@/lib/auth/callback";
import { rememberListener } from "@/lib/auth/remember";
import { safeNextPath } from "@/lib/auth/next";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Google and older email links land here with a one-time code (FR-ACC-01).
 * The code is paired with the browser cookie from the sign-in attempt (`sb_flow_id`).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const flowId = pkceFlowId(searchParams.get("sb_flow_id"));
    const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error) {
      await rememberListener(next);
      return NextResponse.redirect(`${origin}${safeNextPath(next)}`);
    }
  }
  return NextResponse.redirect(`${origin}${signInErrorPath(next)}`);
}
