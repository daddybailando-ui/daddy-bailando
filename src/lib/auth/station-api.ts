import { NextResponse } from "next/server";
import { getListener } from "@/lib/auth/listener";
import { getStationForAccount, type StationRow } from "@/lib/data/stations";
import { getDb, type Db } from "@/lib/db/client";
import { supabaseConfigured } from "@/lib/supabase/server";

export type StationContext = { db: Db; station: StationRow };

/**
 * Wraps a station API route (FR-IND-11, FR-IND-12): the station always comes from the signed-in
 * session, never from the request. 401 means not signed in, 403 means signed in but not an approved
 * station (or access was revoked).
 */
export async function stationRoute(handler: (context: StationContext) => Promise<Response>): Promise<Response> {
  const db = getDb();
  if (!db || !supabaseConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const account = await getListener();
  if (!account) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const station = await getStationForAccount(db, account);
  if (!station) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return handler({ db, station });
}
