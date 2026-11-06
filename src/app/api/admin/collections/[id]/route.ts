import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/admin/api";
import { deleteCollection, updateCollection } from "@/lib/data/collections";
import { revalidateCollectionPages } from "@/lib/revalidate";
import { collectionUpdateSchema } from "@/lib/validation/collection";

const idSchema = z.string().uuid();

/** FR-ADM-07: title, description, song order and cover are saved together. */
export const PATCH = adminRoute<{ id: string }>("collections", async (request, { session, db }, params) => {
  const id = idSchema.parse(params.id);
  const input = collectionUpdateSchema.parse(await request.json());
  try {
    const saved = await updateCollection(db, session, id, input);
    revalidateCollectionPages();
    return NextResponse.json(saved);
  } catch (error) {
    // Messages from updateCollection are safe to show: they name the rule that failed.
    const message = error instanceof Error ? error.message : "Could not save";
    if (/not found|Unknown song|cover song/.test(message)) return NextResponse.json({ error: message }, { status: 422 });
    throw error;
  }
});

export const DELETE = adminRoute<{ id: string }>("collections", async (_request, { session, db }, params) => {
  const id = idSchema.parse(params.id);
  const slug = await deleteCollection(db, session, id);
  if (!slug) return NextResponse.json({ error: "Collection not found" }, { status: 404 });
  revalidateCollectionPages();
  return NextResponse.json({ ok: true });
});
