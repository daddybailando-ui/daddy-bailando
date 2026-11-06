import { buildSampleWav, isSampleSongId } from "@/lib/player/sample-audio";

export const dynamic = "force-dynamic";

/** Placeholder audio for sample songs only. Real songs are never served through this route. */
export async function GET(request: Request, context: { params: Promise<{ file: string }> }) {
  const { file } = await context.params;
  const songId = file.replace(/\.wav$/, "");
  if (!isSampleSongId(songId)) return new Response(null, { status: 404 });

  const bytes = buildSampleWav(songId);
  const headers: Record<string, string> = {
    "Content-Type": "audio/wav",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
    if (start >= bytes.length || start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.length}` } });
    }
    const slice = bytes.slice(start, end + 1);
    return new Response(slice as BodyInit, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
        "Content-Length": String(slice.length),
      },
    });
  }
  return new Response(bytes as BodyInit, { headers: { ...headers, "Content-Length": String(bytes.length) } });
}
