import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { updateSong } from "@/lib/data/songs-admin";
import { revalidateSongPages } from "@/lib/revalidate";
import { songInputSchema } from "@/lib/validation/song";

const idSchema = z.string().uuid();

export const PATCH = adminRoute<{ id: string }>("songs", async (request, { session, db }, params) => {
  const id = idSchema.parse(params.id);
  const input = songInputSchema.parse(await request.json());
  const song = await updateSong(db, session, id, input);
  revalidateSongPages(song.slug);
  return NextResponse.json({ id: song.id, slug: song.slug, status: song.status });
});
