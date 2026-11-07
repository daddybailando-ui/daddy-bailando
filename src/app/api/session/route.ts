import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { clientKey, isRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/**
 * Tells the page whether the visitor is signed in, so buttons can open the sign-in dialog without
 * a round trip to the protected route first. It answers yes or no, plus the name, email and picture
 * already stored for the account (FR-ACC-01). Every protected route still checks the session itself.
 */
export async function GET(request: Request) {
  if (await isRateLimited(`session:${clientKey(request)}`, 60)) {
    return NextResponse.json({ error: "limited" }, { status: 429, headers: noStore });
  }
  const user = await getSessionUser();
  return NextResponse.json(
    { signedIn: Boolean(user), email: user?.email ?? null, name: user?.name ?? null, avatarUrl: user?.avatarUrl ?? null },
    { headers: noStore },
  );
}
