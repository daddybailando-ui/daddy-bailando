import { NextResponse } from "next/server";
import { listenerRoute, playlistError, readJson, stringList } from "@/lib/auth/listener-api";
import { isUuid } from "@/lib/data/orders";
import { addSongToPlaylist, removeSongFromPlaylist, reorderPlaylistSongs } from "@/lib/data/playlists";

type Context = { params: Promise<{ id: string }> };

/** Adds a song (FR-ACC-04). Limits come from the plans table (FR-ACC-05). */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  return listenerRoute(request, async ({ db, account }) => {
    const { songId } = await readJson(request);
    if (!isUuid(id) || typeof songId !== "string" || !isUuid(songId)) return playlistError("invalid");
    const result = await addSongToPlaylist(db, account.id, id, songId);
    return result.ok ? NextResponse.json(result.value, { status: 201 }) : playlistError(result.error);
  });
}

/** Removes a song: `{ songId }` in the body. */
export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  return listenerRoute(request, async ({ db, account }) => {
    const { songId } = await readJson(request);
    if (!isUuid(id) || typeof songId !== "string" || !isUuid(songId)) return playlistError("invalid");
    return (await removeSongFromPlaylist(db, account.id, id, songId))
      ? NextResponse.json({ ok: true })
      : playlistError("not_found");
  });
}

/** Saves the order of the songs: `{ songIds }` in the new order (FR-ACC-03). */
export async function PUT(request: Request, { params }: Context) {
  const { id } = await params;
  return listenerRoute(request, async ({ db, account }) => {
    const songIds = stringList((await readJson(request)).songIds);
    if (!isUuid(id) || !songIds || !songIds.every(isUuid)) return playlistError("invalid");
    return (await reorderPlaylistSongs(db, account.id, id, songIds))
      ? NextResponse.json({ ok: true })
      : playlistError("invalid");
  });
}
