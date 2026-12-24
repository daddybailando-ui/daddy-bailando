import { asc, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { songs, type SongRow } from "@/lib/db/schema";

export async function lockSongRows(
  db: Db,
  ids: string[],
  mode: "update" | "key share",
): Promise<SongRow[]> {
  const uniqueIds = [...new Set(ids)].sort();
  if (uniqueIds.length === 0) return [];

  const query = db
    .select()
    .from(songs)
    .where(inArray(songs.id, uniqueIds))
    .orderBy(asc(songs.id));
  return mode === "update" ? query.for("update") : query.for("key share");
}
