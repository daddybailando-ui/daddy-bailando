import { NextResponse } from "next/server";
import { searchSongs } from "@/lib/data/songs-public";
import { PAGE_SIZE, parseLibraryQuery } from "@/lib/library/params";
import { clientKey, isRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** FR-LIB-09: the next 24 songs for "Load more". The cursor is the number of songs already shown. */
export async function GET(request: Request) {
  if (await isRateLimited(`songs:${clientKey(request)}`, 120)) {
    return NextResponse.json({ error: "limited" }, { status: 429 });
  }
  const { searchParams } = new URL(request.url);
  const query = parseLibraryQuery(searchParams);
  const cursor = Number(searchParams.get("cursor") ?? "0");
  const offset = Number.isInteger(cursor) && cursor >= 0 && cursor < 100_000 ? cursor : 0;
  // "Play all" asks for bigger pages (up to 48) to fill the queue quickly.
  const wanted = Number(searchParams.get("limit") ?? PAGE_SIZE);
  const limit = Number.isInteger(wanted) && wanted >= 1 && wanted <= 48 ? wanted : PAGE_SIZE;
  try {
    const page = await searchSongs(query, { limit, offset });
    return NextResponse.json(page, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
