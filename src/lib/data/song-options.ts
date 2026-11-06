import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { SAMPLE_SONGS } from "@/lib/sample-data";

export type SongOption = { id: string; slug: string; title: string; catalogueId: string };

/** Published songs for the licence multi-select (FR-IND-05). Sample songs in sample mode. */
export const listSongOptions = cache(async (): Promise<SongOption[]> => {
  const db = getDb();
  if (!db) {
    return SAMPLE_SONGS.filter((song) => !song.upcoming).map((song) => ({
      id: song.id,
      slug: song.slug,
      title: song.title,
      catalogueId: song.catalogueId,
    }));
  }
  return db
    .select({ id: songs.id, slug: songs.slug, title: songs.title, catalogueId: songs.catalogueId })
    .from(songs)
    .where(and(eq(songs.status, "published"), or(isNull(songs.releaseAt), lte(songs.releaseAt, sql`now()`))))
    .orderBy(asc(songs.title))
    .limit(500);
});
