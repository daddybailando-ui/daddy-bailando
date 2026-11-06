import { NextResponse } from "next/server";
import { listenerRoute, playlistError, readJson, stringList } from "@/lib/auth/listener-api";
import { isUuid } from "@/lib/data/orders";
import { createPlaylist, getPlaylistLimits, listPlaylists, reorderPlaylists } from "@/lib/data/playlists";

/** The signed-in listener's playlists; `?song=` marks the ones that already hold that song (FR-ACC-04). */
export async function GET(request: Request) {
  return listenerRoute(request, async ({ db, account }) => {
    const song = new URL(request.url).searchParams.get("song") ?? undefined;
    if (song !== undefined && !isUuid(song)) return playlistError("invalid");
    const [list, limits] = await Promise.all([listPlaylists(db, account.id, song), getPlaylistLimits(db, account.id)]);
    return NextResponse.json({ playlists: list, limits }, { headers: { "Cache-Control": "private, no-store" } });
  });
}

/** Creates a playlist, optionally with its first song (FR-ACC-03). */
export async function POST(request: Request) {
  return listenerRoute(request, async ({ db, account }) => {
    const body = await readJson(request);
    const songId = typeof body.songId === "string" ? body.songId : undefined;
    if (songId !== undefined && !isUuid(songId)) return playlistError("invalid");
    const result = await createPlaylist(db, account.id, body.title, songId);
    if (!result.ok) return playlistError(result.error);
    return NextResponse.json({ playlist: result.value }, { status: 201 });
  });
}

/** Saves the order of the playlists. */
export async function PUT(request: Request) {
  return listenerRoute(request, async ({ db, account }) => {
    const ids = stringList((await readJson(request)).ids);
    if (!ids || !ids.every(isUuid)) return playlistError("invalid");
    return (await reorderPlaylists(db, account.id, ids)) ? NextResponse.json({ ok: true }) : playlistError("invalid");
  });
}
