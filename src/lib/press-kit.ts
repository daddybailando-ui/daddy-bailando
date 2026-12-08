import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { SAMPLE_SONGS } from "@/lib/sample-data";

/** Stable download name. The version date lives inside README.txt (FR-ABOUT-05, decision 79). */
export const PRESS_KIT_FILENAME = "daddy-bailando-press-kit.zip";

export type PressKitSong = { catalogueId: string; title: string };

export function formatPressKitSongList(rows: ReadonlyArray<PressKitSong>, emptyNote: string): string {
  if (rows.length === 0) return emptyNote;
  const lines = [...rows]
    .sort((a, b) => a.catalogueId.localeCompare(b.catalogueId) || a.title.localeCompare(b.title))
    .map((song) => `${song.catalogueId}\t${song.title}`);
  return ["Catalogue id\tTitle", ...lines].join("\n");
}

export function pressKitReadme(input: {
  bio: string;
  contactEmail: string | null;
  siteUrl: string;
  versionDate: string;
  assetsNote: string;
}): string {
  return [
    "Daddy Bailando press kit",
    `Version date: ${input.versionDate}`,
    "",
    input.bio.trim(),
    "",
    `Contact: ${input.contactEmail ?? "see the Contact page"}`,
    `Site: ${input.siteUrl}`,
    "",
    input.assetsNote,
  ].join("\n");
}

/** Published catalogue for the press ZIP. Sample songs when no database is connected. */
export async function listPressKitSongs(): Promise<PressKitSong[]> {
  const db = getDb();
  if (!db) {
    return SAMPLE_SONGS.filter((song) => !song.upcoming).map((song) => ({
      catalogueId: song.catalogueId,
      title: song.title,
    }));
  }
  return db
    .select({ catalogueId: songs.catalogueId, title: songs.title })
    .from(songs)
    .where(and(eq(songs.status, "published"), or(isNull(songs.releaseAt), lte(songs.releaseAt, sql`now()`))))
    .orderBy(asc(songs.catalogueId))
    .limit(1000);
}
