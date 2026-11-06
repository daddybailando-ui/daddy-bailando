import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/http";
import { createSupabaseServerClient, supabaseConfigured } from "@/lib/supabase/server";

/** Ends the session (FR-ACC-08). A form post, so it works without scripts; goes back to the home page. */
export async function POST(request: NextRequest) {
  const { origin } = new URL(request.url);
  if (!isSameOrigin(request)) return new NextResponse(null, { status: 403 });
  if (supabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  const to = new URL(request.url).searchParams.get("to");
  const path = to === "/de" || to === "/es" || to === "/fr" ? to : "/";
  return NextResponse.redirect(`${origin}${path}`, 303);
}
