import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { canDeleteOrArchiveSongs } from "@/lib/admin/song-destructive";
import { archiveSong } from "@/lib/data/songs-admin";
import { revalidateSongPages } from "@/lib/revalidate";

export const POST = adminRoute<{ id: string }>("songs", async (_request, { session, db }, params) => {
  if (!canDeleteOrArchiveSongs(session.email)) {
    return NextResponse.json({ error: "Not allowed to delete or archive songs" }, { status: 403 });
  }
  const id = z.string().uuid().parse(params.id);
  const result = await archiveSong(db, session, id);
  if (!result.ok) {
    const status = result.reason === "not_found" ? 404 : 409;
    return NextResponse.json(
      { error: result.reason === "not_found" ? "Song not found" : "Song is already archived" },
      { status },
    );
  }
  revalidateSongPages(result.song.slug);
  return NextResponse.json({ id, archived: true });
});
