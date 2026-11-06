import { NextResponse } from "next/server";
import { readJson } from "@/lib/auth/listener-api";
import { stationRoute } from "@/lib/auth/station-api";
import { createPlayReport } from "@/lib/data/stations";
import { isSameOrigin } from "@/lib/http";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { playReportSchema } from "@/lib/validation/station-report";

export const dynamic = "force-dynamic";

/** FR-IND-11 play report form. Errors name the field so the form can show them beside it (FR-IND-16). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return stationRoute(async ({ db, station }) => {
    if (await isRateLimited(`station-report:${station.id}:${clientKey(request)}`, 60)) {
      return NextResponse.json({ error: "limited" }, { status: 429 });
    }
    const parsed = playReportSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "")))].filter(Boolean);
      return NextResponse.json({ error: "invalid", fields }, { status: 422 });
    }
    const result = await createPlayReport(db, station, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error, fields: ["songId"] }, { status: 422 });
    }
    return NextResponse.json({ ok: true, id: result.id }, { status: 201 });
  });
}
