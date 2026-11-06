import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { samples } from "./songs-public";

export type SitemapSong = { slug: string; updatedAt: Date };

/** Published songs whose release date has passed; upcoming songs stay out of the sitemap. */
export async function listSitemapSongs(): Promise<SitemapSong[]> {
  const db = getDb();
  if (!db) {
    const now = new Date();
    return samples().map((song) => ({ slug: song.slug, updatedAt: now }));
  }
  return db
    .select({ slug: songs.slug, updatedAt: songs.updatedAt })
    .from(songs)
    .where(and(eq(songs.status, "published"), or(isNull(songs.releaseAt), lte(songs.releaseAt, sql`now()`))));
}
