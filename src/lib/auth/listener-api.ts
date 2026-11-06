import { NextResponse } from "next/server";
import { getListener } from "@/lib/auth/listener";
import type { AccountRow } from "@/lib/data/accounts";
import { getDb, type Db } from "@/lib/db/client";
import { isSameOrigin } from "@/lib/http";
import type { PlaylistError } from "@/lib/playlists-shared";
import { supabaseConfigured } from "@/lib/supabase/server";

export type ListenerContext = { db: Db; account: AccountRow };

/**
 * Wraps a listener API route: same-site requests only, sign-in required, and the account always
 * comes from the session (never from the request). 401 tells the page to show the sign-in sheet.
 */
export async function listenerRoute(
  request: Request,
  handler: (context: ListenerContext) => Promise<Response>,
): Promise<Response> {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const db = getDb();
  if (!db || !supabaseConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const account = await getListener();
  if (!account) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return handler({ db, account });
}

const STATUS: Record<PlaylistError, number> = {
  playlist_limit: 409,
  song_limit: 409,
  not_found: 404,
  invalid: 422,
};

export function playlistError(error: PlaylistError): Response {
  return NextResponse.json({ error }, { status: STATUS[error] });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function stringList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 1000) return null;
  return value.every((item): item is string => typeof item === "string") ? value : null;
}
