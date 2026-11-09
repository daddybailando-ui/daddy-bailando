import { NextResponse } from "next/server";
import { searchAlbums, searchSongs } from "@/lib/data/songs-public";
import { parseLibraryQuery } from "@/lib/library/params";
import { clientKey, isRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** FR-LIB-13: the top five songs for the search overlay, plus the total for "See all results". */
export async function GET(request: Request) {
  if (await isRateLimited(`search:${clientKey(request)}`, 60)) {
    return NextResponse.json({ error: "limited" }, { status: 429 });
  }
  const { searchParams } = new URL(request.url);
  const query = parseLibraryQuery({ q: searchParams.get("q") ?? "" });
  if (query.q.length < 2) return NextResponse.json({ songs: [], total: 0 });
  try {
    const [page, albums] = await Promise.all([searchSongs(query, { limit: 5 }), searchAlbums(query.q)]);
    return NextResponse.json(
      { songs: page.songs, total: page.total, albums: albums.slice(0, 5) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
