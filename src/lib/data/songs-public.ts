import { listAlbumsDb, type PublicAlbum } from "@/lib/data/collections";
import { getDb } from "@/lib/db/client";
import { facetsFromDb, searchSongsDb } from "@/lib/library/db";
import { facetsFromMemory, searchMemory } from "@/lib/library/memory";
import { PAGE_SIZE, type LibraryFacets, type LibraryPage, type LibraryQuery } from "@/lib/library/params";
import { sampleCatalogue } from "@/lib/sample-data";
import type { SongSummary } from "@/lib/types";

let catalogue: SongSummary[] | null = null;

/** Without a database the site runs on 500 sample songs so the library can be built and tested. */
export function samples(): SongSummary[] {
  catalogue ??= sampleCatalogue(500);
  return catalogue;
}

export async function searchSongs(
  query: LibraryQuery,
  page: { limit?: number; offset?: number } = {},
): Promise<LibraryPage> {
  const limit = Math.min(Math.max(1, page.limit ?? PAGE_SIZE), 48);
  const offset = Math.max(0, page.offset ?? 0);
  const db = getDb();
  if (!db) return searchMemory(samples(), query, { limit, offset });
  return searchSongsDb(db, query, { limit, offset });
}

/** Albums for the home page, the song library and search. Empty in sample mode. */
export async function searchAlbums(q = ""): Promise<PublicAlbum[]> {
  const db = getDb();
  if (!db) return [];
  return listAlbumsDb(db, q);
}

export async function getLibraryFacets(): Promise<LibraryFacets> {
  const db = getDb();
  if (!db) return facetsFromMemory(samples());
  return facetsFromDb(db);
}
