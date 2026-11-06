import { stationRoute } from "@/lib/auth/station-api";
import { cueSheetCsv, listStationSongs } from "@/lib/data/stations";

export const dynamic = "force-dynamic";

/** FR-IND-11: cue sheet CSV for approved stations. */
export async function GET() {
  return stationRoute(async ({ db }) => {
    const csv = cueSheetCsv(await listStationSongs(db));
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="daddy-bailando-cue-sheet.csv"',
        "Cache-Control": "no-store",
      },
    });
  });
}
