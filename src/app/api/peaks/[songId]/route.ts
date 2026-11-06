import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { parsePeaksFile, samplePeaks } from "@/lib/player/peaks";
import { isSampleSongId } from "@/lib/player/sample-audio";
import { getObjectBytes, storageConfigured } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CACHE = "public, max-age=3600, s-maxage=86400";

/** FR-PLAY-08: waveform peaks made at upload. The browser never decodes the audio. */
export async function GET(_request: Request, context: { params: Promise<{ songId: string }> }) {
  const { songId } = await context.params;
  const db = getDb();

  if (!db) {
    if (!isSampleSongId(songId)) return NextResponse.json({ error: "unavailable" }, { status: 503 });
    return NextResponse.json({ peaks: samplePeaks(songId) }, { headers: { "Cache-Control": CACHE } });
  }
  if (!UUID.test(songId)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const [song] = await db
    .select({ peaksKey: songs.peaksKey })
    .from(songs)
    .where(and(eq(songs.id, songId), eq(songs.status, "published")))
    .limit(1);
  if (!song?.peaksKey) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!storageConfigured()) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  try {
    const bytes = await getObjectBytes("private", song.peaksKey);
    const peaks = parsePeaksFile(JSON.parse(new TextDecoder().decode(bytes)));
    if (!peaks) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ peaks }, { headers: { "Cache-Control": CACHE } });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
