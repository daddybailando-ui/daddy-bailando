import { and, eq, sql } from "drizzle-orm";
import { getDb, type Db } from "@/lib/db/client";
import { shortLinks, shortLinkVisits, songs } from "@/lib/db/schema";
import { sampleShortCode } from "@/lib/sample-data";
import { samples } from "./songs-public";

/** Where a short link visit came from (FR-SONG-06, PRD section 8). Anything else counts as "other". */
export const SHORT_LINK_SOURCES = ["qr", "radio", "youtube", "other"] as const;
export type ShortLinkSource = (typeof SHORT_LINK_SOURCES)[number];

export function parseShortLinkSource(value: string | null | undefined): ShortLinkSource {
  const clean = (value ?? "").toLowerCase();
  return (SHORT_LINK_SOURCES as readonly string[]).includes(clean) ? (clean as ShortLinkSource) : "other";
}

const CODE = /^[a-z0-9]{3,12}$/i;

/**
 * Finds the song slug for a short code and records the visit with its source. An unknown code,
 * or a song that is no longer published, returns null so the caller can send the visitor to the library.
 */
export async function resolveShortLink(
  code: string,
  source: ShortLinkSource,
  db: Db | null = getDb(),
): Promise<string | null> {
  if (!CODE.test(code)) return null;

  if (!db) {
    const wanted = code.toLowerCase();
    return samples().find((song) => sampleShortCode(song.catalogueId) === wanted)?.slug ?? null;
  }

  const [row] = await db
    .select({ linkId: shortLinks.id, slug: songs.slug })
    .from(shortLinks)
    .innerJoin(songs, eq(songs.id, shortLinks.songId))
    .where(and(eq(shortLinks.code, code.toLowerCase()), eq(songs.status, "published")))
    .limit(1);
  if (!row) return null;

  // Counting is best effort: a failed write must never stop the visitor reaching the song.
  try {
    await db.transaction(async (tx) => {
      await tx.insert(shortLinkVisits).values({ shortLinkId: row.linkId, source });
      await tx
        .update(shortLinks)
        .set({ visits: sql`${shortLinks.visits} + 1` })
        .where(eq(shortLinks.id, row.linkId));
    });
  } catch {
    // ignored on purpose
  }
  return row.slug;
}
