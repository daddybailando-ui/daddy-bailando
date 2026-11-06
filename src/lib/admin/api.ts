import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAdminSessionOrNull, type AdminSession, type Permission } from "@/lib/admin/auth";
import { getDb, type Db } from "@/lib/db/client";
import { PublishBlockedError } from "@/lib/data/publish";

type Context = { session: AdminSession; db: Db };

/** Wraps an admin route: checks sign-in, MFA and permission, then maps errors to JSON. */
export function adminRoute<P>(
  permission: Permission,
  handler: (request: Request, context: Context, params: P) => Promise<Response>,
) {
  return async (request: Request, extra: { params: Promise<P> }): Promise<Response> => {
    const session = await getAdminSessionOrNull(permission);
    if (!session) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
    const db = getDb();
    if (!db) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });
    try {
      return await handler(request, { session, db }, await extra.params);
    } catch (error) {
      if (error instanceof ZodError) {
        return NextResponse.json({ error: "Invalid input", issues: error.issues }, { status: 422 });
      }
      if (error instanceof PublishBlockedError) {
        return NextResponse.json({ error: error.message, blockers: error.blockers }, { status: 409 });
      }
      console.error("[admin api]", error);
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}
