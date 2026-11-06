import { NextResponse } from "next/server";
import { stationRoute } from "@/lib/auth/station-api";
import { stationDownloadTarget } from "@/lib/data/stations";
import { clientKey, isRateLimited } from "@/lib/rate-limit";
import { signedDownloadUrl, storageConfigured } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMATS = new Set(["wav", "mp3", "m4a"]);
const noStore = { "Cache-Control": "no-store" };

/**
 * FR-IND-11: a station downloads a broadcast file. The file is looked up from the song id and the
 * format on the server, and the station is sent to an address that works for one minute. The private
 * storage path is never shown.
 */
export async function GET(request: Request) {
  return stationRoute(async ({ db, station }) => {
    if (await isRateLimited(`station-download:${station.id}:${clientKey(request)}`, 120)) {
      return NextResponse.json({ error: "limited" }, { status: 429, headers: noStore });
    }
    const url = new URL(request.url);
    const songId = url.searchParams.get("song") ?? "";
    const format = url.searchParams.get("format") ?? "";
    if (!UUID.test(songId) || !FORMATS.has(format)) {
      return NextResponse.json({ error: "invalid" }, { status: 400, headers: noStore });
    }
    if (!storageConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });

    const target = await stationDownloadTarget(db, songId, format);
    if (!target) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
    try {
      const signed = await signedDownloadUrl(target.key, { expiresInSeconds: 60, downloadName: target.filename });
      return NextResponse.redirect(signed, { status: 302, headers: noStore });
    } catch (error) {
      console.error("[stations] could not sign the address", error);
      return NextResponse.json({ error: "unavailable" }, { status: 503, headers: noStore });
    }
  });
}
