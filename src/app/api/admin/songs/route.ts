import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/api";
import { createSong } from "@/lib/data/songs-admin";
import { songInputSchema } from "@/lib/validation/song";

export const POST = adminRoute<Record<string, never>>("songs", async (request, { session, db }) => {
  const input = songInputSchema.parse(await request.json());
  const song = await createSong(db, session, input);
  return NextResponse.json({ id: song.id, slug: song.slug }, { status: 201 });
});
