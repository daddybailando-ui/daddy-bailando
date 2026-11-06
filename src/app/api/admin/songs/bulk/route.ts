import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { bulkAction } from "@/lib/data/songs-admin";
import { revalidateSongPages } from "@/lib/revalidate";

const bodySchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(500),
  action: z.enum(["publish", "unpublish", "feature", "unfeature"]),
});

export const POST = adminRoute<Record<string, never>>("songs", async (request, { session, db }) => {
  const { ids, action } = bodySchema.parse(await request.json());
  const results = await bulkAction(db, session, ids, action);
  revalidateSongPages();
  return NextResponse.json({ results });
});
