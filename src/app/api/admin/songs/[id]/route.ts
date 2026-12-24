import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { canDeleteOrArchiveSongs } from "@/lib/admin/song-destructive";
import {
  deleteSong,
  SongDeleteOperationError,
  updateSong,
  writeAudit,
} from "@/lib/data/songs-admin";
import { revalidateSongPages } from "@/lib/revalidate";
import { deleteSongObjects } from "@/lib/storage/r2";
import { songInputSchema } from "@/lib/validation/song";

const idSchema = z.string().uuid();

export const PATCH = adminRoute<{ id: string }>("songs", async (request, { session, db }, params) => {
  const id = idSchema.parse(params.id);
  const input = songInputSchema.parse(await request.json());
  const song = await updateSong(db, session, id, input);
  revalidateSongPages(song.slug);
  return NextResponse.json({ id: song.id, slug: song.slug, status: song.status });
});

export const DELETE = adminRoute<{ id: string }>("songs", async (_request, { session, db }, params) => {
  if (!canDeleteOrArchiveSongs(session.email)) {
    return NextResponse.json({ error: "Not allowed to delete or archive songs" }, { status: 403 });
  }
  const id = idSchema.parse(params.id);
  let result;
  try {
    result = await deleteSong(db, session, id, deleteSongObjects);
  } catch (error) {
    if (!(error instanceof SongDeleteOperationError)) throw error;
    revalidateSongPages(error.slug);
    await writeAudit(db, session, "song.delete_failed", id, { phase: error.phase });
    const response =
      error.phase === "storage"
        ? {
            error: "R2 cleanup failed. The song was archived and hidden because some files may already be gone.",
          }
        : {
            error: "R2 cleanup completed, but database deletion failed. The song was archived and hidden.",
          };
    return NextResponse.json(response, { status: error.phase === "storage" ? 502 : 500 });
  }
  if (!result.ok) {
    if (result.reason === "not_found") return NextResponse.json({ error: "Song not found" }, { status: 404 });
    if (result.reason === "already_archived") {
      return NextResponse.json({ error: "Archived songs cannot be deleted from this list" }, { status: 409 });
    }
    return NextResponse.json(
      {
        error: "This song is linked to other records and cannot be permanently deleted.",
        linkedTo: result.linkedTo,
        archiveAvailable: true,
      },
      { status: 409 },
    );
  }
  revalidateSongPages(result.slug);
  return NextResponse.json({ id, deleted: true });
});
