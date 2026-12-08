import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { collectionSongs, collections, playEvents, songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { sampleCatalogue } from "@/lib/sample-data";
import { albumsForSongDb, listAlbumsDb } from "@/lib/data/collections";
import { facetsFromDb, searchSongsDb } from "./db";
import { highlight, tokenize, wordMatch } from "./match";
import { facetsFromMemory, searchMemory } from "./memory";
import {
  EMPTY_QUERY,
  activeFilterCount,
  parseLibraryQuery,
  toQueryString,
  type LibraryQuery,
} from "./params";

const query = (patch: Partial<LibraryQuery> = {}): LibraryQuery => ({ ...EMPTY_QUERY, ...patch });

describe("address state (FR-LIB-08)", () => {
  it("round-trips search, filters and sort through the address", () => {
    const original = query({ q: "regae", style: ["Reggae", "Latin"], year: [2025], sort: "title", allVersions: true });
    const text = toQueryString(original);
    const parsed = parseLibraryQuery(new URLSearchParams(text));
    expect(parsed).toMatchObject({
      q: "regae",
      style: ["Reggae", "Latin"],
      year: [2025],
      sort: "title",
      allVersions: true,
    });
  });

  it("leaves out defaults and picks best match when a search word is typed", () => {
    expect(toQueryString(query())).toBe("");
    expect(parseLibraryQuery({ q: "love" }).sort).toBe("relevance");
    expect(toQueryString(parseLibraryQuery({ q: "love" }))).toBe("q=love");
    expect(parseLibraryQuery({ sort: "relevance" }).sort).toBe("newest");
  });

  it("clamps hostile input", () => {
    const parsed = parseLibraryQuery({
      q: "x".repeat(500),
      year: ["abc", "99999", "2025"],
      available: ["stream", "bogus"],
      sort: "drop table",
      style: Array.from({ length: 50 }, (_, i) => `s${i}`),
    });
    expect(parsed.q).toHaveLength(100);
    expect(parsed.year).toEqual([2025]);
    expect(parsed.available).toEqual(["stream"]);
    expect(parsed.sort).toBe("relevance");
    expect(parsed.style.length).toBeLessThanOrEqual(12);
    expect(activeFilterCount(parsed)).toBeGreaterThan(0);
  });
});

describe("typo-tolerant matching (FR-LIB-02)", () => {
  it("matches exact words, prefixes and one typo", () => {
    expect(wordMatch("reggae", "reggae")).toBe(3);
    expect(wordMatch("reg", "reggae")).toBe(2);
    expect(wordMatch("regae", "reggae")).toBe(1);
    expect(wordMatch("reg", "disco")).toBe(0);
    expect(wordMatch("dog", "dig")).toBe(0);
  });

  it("ignores accents and case", () => {
    expect(tokenize("Sól Y Sombra")).toEqual(["sol", "y", "sombra"]);
    expect(wordMatch("sol", "sol")).toBe(3);
  });

  it("marks the words that matched", () => {
    const parts = highlight("Tropical Sunrise", "tropcal");
    expect(parts).toEqual([
      { text: "Tropical", match: true },
      { text: " Sunrise", match: false },
    ]);
    expect(highlight("Anything", "")).toEqual([{ text: "Anything", match: false }]);
  });
});

describe("library search with 500 sample songs (FR-LIB-14)", () => {
  const catalogue = sampleCatalogue(500);
  const page = { limit: 24, offset: 0 };

  it("has 500 songs and pages through them 24 at a time", () => {
    expect(catalogue).toHaveLength(500);
    const first = searchMemory(catalogue, query(), page);
    expect(first.songs).toHaveLength(24);
    expect(first.total).toBe(500);
    expect(first.nextCursor).toBe(24);
    const second = searchMemory(catalogue, query(), { limit: 24, offset: first.nextCursor ?? 0 });
    expect(second.songs[0]?.id).not.toBe(first.songs[0]?.id);
    const last = searchMemory(catalogue, query(), { limit: 24, offset: 480 });
    expect(last.nextCursor).toBeNull();
  });

  it("finds a song despite a typo and combines filters", () => {
    const typo = searchMemory(catalogue, query({ q: "regae", sort: "relevance" }), page);
    expect(typo.total).toBeGreaterThan(0);
    expect(typo.songs.every((song) => song.style === "Reggae")).toBe(true);

    const filtered = searchMemory(catalogue, query({ style: ["Disco"], year: [2025], language: ["en"] }), page);
    expect(filtered.songs.every((song) => song.style === "Disco" && song.year === 2025)).toBe(true);
  });

  it("sorts A to Z, oldest and newest", () => {
    const a = searchMemory(catalogue, query({ sort: "title" }), page).songs.map((song) => song.title);
    expect([...a].sort((x, y) => x.localeCompare(y, "en", { numeric: true, sensitivity: "base" }))).toEqual(a);
    const newest = searchMemory(catalogue, query({ sort: "newest" }), page).songs[0];
    const oldest = searchMemory(catalogue, query({ sort: "oldest" }), page).songs[0];
    expect(newest?.year ?? 0).toBeGreaterThanOrEqual(oldest?.year ?? 0);
  });

  it("returns an empty result for unknown words", () => {
    expect(searchMemory(catalogue, query({ q: "zzzzqx" }), page).total).toBe(0);
  });

  it("filters 500 songs in well under 150 ms", () => {
    const started = performance.now();
    for (let i = 0; i < 20; i += 1) {
      searchMemory(catalogue, query({ q: "tropcal pop", style: ["Tropical Pop"], sort: "relevance" }), page);
    }
    expect((performance.now() - started) / 20).toBeLessThan(150);
  });

  it("lists the filter choices", () => {
    const facets = facetsFromMemory(catalogue);
    expect(facets.total).toBe(500);
    expect(facets.styles).toContain("Reggae");
    expect(facets.years).toEqual([...facets.years].sort((x, y) => y - x));
  });
});

describe("library search in the database (FR-LIB-02, 03, 04, 09)", () => {
  let db: Db;
  let popularId = "";
  let hiddenId = "";
  let singleId = "";

  beforeAll(async () => {
    db = await createTestDb();
    const base = { rightsHolder: "Daddy Bailando", lengthSeconds: 200 };
    const rows = [
      { slug: "island-reggae", catalogueId: "DB-001", title: "Island Reggae", style: "Reggae", mood: "Sunny", language: "en", lyrics: "palm trees and sunshine" },
      { slug: "noche-latina", catalogueId: "DB-002", title: "Noche Latina", style: "Latin", mood: "Party", language: "es", lyrics: "bailando toda la noche" },
      { slug: "disco-fever", catalogueId: "DB-003", title: "Disco Fever", style: "Disco", mood: "Party", language: "en", lyrics: null },
      { slug: "island-reggae-extended", catalogueId: "DB-004", title: "Island Reggae Extended", style: "Reggae", mood: "Sunny", language: "en", lyrics: null },
      { slug: "secret-draft", catalogueId: "DB-005", title: "Secret Draft", style: "Reggae", mood: "Sunny", language: "en", lyrics: null, status: "draft" as const },
      { slug: "hidden-track", catalogueId: "DB-006", title: "Hidden Track", style: "Reggae", mood: "Quiet", language: "en", lyrics: null },
    ];
    const inserted = await db
      .insert(songs)
      .values(rows.map((row) => ({ ...base, status: "published" as const, ...row })))
      .returning({ id: songs.id, slug: songs.slug });
    const bySlug = new Map(inserted.map((row) => [row.slug, row.id]));
    const parent = bySlug.get("island-reggae");
    await db
      .update(songs)
      .set({ parentSongId: parent ?? null, versionLabel: "Extended" })
      .where(eq(songs.slug, "island-reggae-extended"));
    await db.update(songs).set({ catalogueRole: "album_track" }).where(eq(songs.slug, "hidden-track"));
    // Noche Latina has the most plays; Disco Fever has fewer; Island Reggae has none.
    popularId = bySlug.get("noche-latina") ?? "";
    hiddenId = bySlug.get("hidden-track") ?? "";
    singleId = bySlug.get("island-reggae") ?? "";
    const disco = bySlug.get("disco-fever") ?? "";
    await db.insert(playEvents).values([
      { songId: popularId, sessionId: "s1-abcdefgh", seconds: 31 },
      { songId: popularId, sessionId: "s2-abcdefgh", seconds: 31 },
      { songId: popularId, sessionId: "s3-abcdefgh", seconds: 31 },
      { songId: disco, sessionId: "s1-abcdefgh", seconds: 31 },
    ]);
    const [set] = await db.insert(collections).values({ title: "Summer", slug: "summer" }).returning({ id: collections.id });
    const [singles] = await db
      .insert(collections)
      .values({ title: "Singles", slug: "singles" })
      .returning({ id: collections.id });
    await db.insert(collectionSongs).values([
      { collectionId: set?.id ?? "", songId: bySlug.get("hidden-track") ?? "", position: 1 },
      { collectionId: singles?.id ?? "", songId: bySlug.get("noche-latina") ?? "", position: 1 },
    ]);
  }, 60_000);

  const page = { limit: 24, offset: 0 };

  it("shows only published songs, one entry per song, with a version count", async () => {
    const result = await searchSongsDb(db, query(), page);
    expect(result.songs.map((song) => song.slug).sort()).toEqual(["disco-fever", "island-reggae", "noche-latina"]);
    expect(result.songs.find((song) => song.slug === "island-reggae")?.versionCount).toBe(2);
    const all = await searchSongsDb(db, query({ allVersions: true }), page);
    expect(all.total).toBe(4);
    expect(all.songs.map((song) => song.slug)).not.toContain("hidden-track");
  });

  it("finds songs by title, style and lyrics, and survives typos", async () => {
    const title = await searchSongsDb(db, query({ q: "disco", sort: "relevance" }), page);
    expect(title.songs[0]?.slug).toBe("disco-fever");
    const lyrics = await searchSongsDb(db, query({ q: "sunshine", sort: "relevance" }), page);
    expect(lyrics.songs.map((song) => song.slug)).toEqual(["island-reggae"]);
    const typo = await searchSongsDb(db, query({ q: "regae", sort: "relevance" }), page);
    expect(typo.songs.map((song) => song.slug)).toContain("island-reggae");
    const prefix = await searchSongsDb(db, query({ q: "noch lat", sort: "relevance" }), page);
    expect(prefix.songs.map((song) => song.slug)).toEqual(["noche-latina"]);
    expect((await searchSongsDb(db, query({ q: "zzzzqx", sort: "relevance" }), page)).total).toBe(0);
  });

  it("does not break on quotes and operators in the search word", async () => {
    for (const q of ["'; drop table songs; --", "a & b | !c", "(((", "\\"]) {
      await expect(searchSongsDb(db, query({ q, sort: "relevance" }), page)).resolves.toBeDefined();
    }
  });

  it("filters by style, language, mood, year and collection", async () => {
    expect((await searchSongsDb(db, query({ style: ["reggae"] }), page)).songs.map((s) => s.slug)).toEqual(["island-reggae"]);
    expect((await searchSongsDb(db, query({ language: ["es"] }), page)).songs.map((s) => s.slug)).toEqual(["noche-latina"]);
    expect((await searchSongsDb(db, query({ mood: ["Party"] }), page)).total).toBe(2);
    expect((await searchSongsDb(db, query({ year: [1999] }), page)).total).toBe(0);
    const byAlbum = await searchSongsDb(db, query({ collection: "summer" }), page);
    expect(byAlbum.songs.map((song) => song.slug).sort()).toEqual(["disco-fever", "island-reggae", "noche-latina"]);
    expect((await searchSongsDb(db, query(), page)).songs.map((song) => song.slug)).not.toContain("hidden-track");
    expect((await searchSongsDb(db, query({ q: "hidden", sort: "relevance" }), page)).total).toBe(0);
    const albums = await listAlbumsDb(db, "hidden");
    expect(albums.map((album) => album.slug)).toEqual(["summer"]);
    expect(await listAlbumsDb(db, "")).toEqual(expect.arrayContaining([expect.objectContaining({ slug: "summer", title: "Summer" })]));
    expect((await listAlbumsDb(db, "")).map((album) => album.slug)).not.toContain("singles");
    expect((await albumsForSongDb(db, hiddenId)).map((album) => album.slug)).toEqual(["summer"]);
    expect(await albumsForSongDb(db, singleId)).toEqual([]);
  });

  it("sorts by title and by plays in the last 30 days", async () => {
    const byTitle = await searchSongsDb(db, query({ sort: "title" }), page);
    expect(byTitle.songs.map((s) => s.title)).toEqual(["Disco Fever", "Island Reggae", "Noche Latina"]);
    const popular = await searchSongsDb(db, query({ sort: "popular" }), page);
    expect(popular.songs.map((s) => s.slug)).toEqual(["noche-latina", "disco-fever", "island-reggae"]);
    expect(popular.songs[0]?.id).toBe(popularId);
  });

  it("pages with a cursor", async () => {
    const first = await searchSongsDb(db, query({ sort: "title" }), { limit: 2, offset: 0 });
    expect(first.nextCursor).toBe(2);
    const second = await searchSongsDb(db, query({ sort: "title" }), { limit: 2, offset: first.nextCursor ?? 0 });
    expect(second.songs).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
  });

  it("lists the filter choices from published songs only", async () => {
    const facets = await facetsFromDb(db);
    expect(facets.total).toBe(3);
    expect(facets.styles).toEqual(["Disco", "Latin", "Reggae"]);
    expect(facets.languages).toEqual(["en", "es"]);
    expect(facets.collections).toEqual([{ slug: "summer", title: "Summer" }]);
  });

  it("lists a single that also belongs to an album (FR-LIB-01)", async () => {
    await db.update(songs).set({ catalogueRole: "single" }).where(eq(songs.slug, "hidden-track"));
    try {
      const result = await searchSongsDb(db, query(), page);
      expect(result.songs.map((song) => song.slug)).toContain("hidden-track");
    } finally {
      await db.update(songs).set({ catalogueRole: "album_track" }).where(eq(songs.slug, "hidden-track"));
    }
  });
});
