import { NextResponse } from "next/server";
import { confirmNotifySignup } from "@/lib/data/notify";
import { getDb } from "@/lib/db/client";

export const dynamic = "force-dynamic";

/** Double opt-in confirmation link from the notify-me email (PRD section 8). */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  const db = getDb();
  const ok = db && token ? await confirmNotifySignup(db, token) : false;
  const destination = new URL(ok ? "/notify/confirmed" : "/notify/invalid", request.url);
  return NextResponse.redirect(destination, 303);
}
