import { NextResponse } from "next/server";
import { listenerRoute, playlistError, readJson } from "@/lib/auth/listener-api";
import { isUuid } from "@/lib/data/orders";
import { deletePlaylist, renamePlaylist } from "@/lib/data/playlists";

type Context = { params: Promise<{ id: string }> };

/** Renames a playlist (FR-ACC-03). */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  return listenerRoute(request, async ({ db, account }) => {
    if (!isUuid(id)) return playlistError("not_found");
    const result = await renamePlaylist(db, account.id, id, (await readJson(request)).title);
    return result.ok ? NextResponse.json({ title: result.value.title }) : playlistError(result.error);
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  return listenerRoute(request, async ({ db, account }) => {
    if (!isUuid(id)) return playlistError("not_found");
    return (await deletePlaylist(db, account.id, id)) ? NextResponse.json({ ok: true }) : playlistError("not_found");
  });
}
