import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/admin/api";
import { createCollection } from "@/lib/data/collections";
import { revalidateCollectionPages } from "@/lib/revalidate";
import { collectionCreateSchema } from "@/lib/validation/collection";

/** FR-ADM-07: create a collection. The address is made from the title. */
export const POST = adminRoute<Record<string, never>>("collections", async (request, { session, db }) => {
  const input = collectionCreateSchema.parse(await request.json());
  const created = await createCollection(db, session, input);
  revalidateCollectionPages();
  return NextResponse.json({ id: created.id, slug: created.slug }, { status: 201 });
});
