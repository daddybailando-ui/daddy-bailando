import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { collectionSongs, collections, platformLinks, shortLinks, shortLinkVisits, songCredits, songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { sampleSongDetail, SAMPLE_SONGS } from "@/lib/sample-data";
import { absoluteUrl, isoDuration, jsonLdString, localePath, shareImageUrl, songJsonLd } from "@/lib/seo";
import { lookupSongDb, relatedSongsDb } from "./song-page";
import { parseShortLinkSource, resolveShortLink } from "./short-links";

describe("song page data in the database (FR-SONG-01 to 18)", () => {
  let db: Db;
  const ids = new Map<string, string>();

  beforeAll(async () => {
    db = await createTestDb();
    const base = { rightsHolder: "Daddy Bailando", lengthSeconds: 200, status: "published" as const };
    const rows = [
      { slug: "island-reggae", catalogueId: "DB-001", title: "Island Reggae", style: "Reggae", story: "A story", lyrics: "la la", isrc: "DE1234567890", youtubeId: "abcdefghijk" },
      { slug: "island-reggae-extended", catalogueId: "DB-002", title: "Island Reggae Extended", style: "Reggae", versionLabel: "Extended" },
      { slug: "reggae-two", catalogueId: "DB-003", title: "Reggae Two", style: "Reggae" },
      { slug: "disco-fever", catalogueId: "DB-004", title: "Disco Fever", style: "Disco" },
      { slug: "party-night", catalogueId: "DB-005", title: "Party Night", style: "Latin" },
      { slug: "secret-draft", catalogueId: "DB-006", title: "Secret Draft", style: "Reggae", status: "draft" as const },
      {
        slug: "next-summer",
        catalogueId: "DB-007",
        title: "Next Summer",
        style: "Reggae",
        releaseAt: new Date(Date.now() + 30 * 86_400_000),
      },
    ];
    const inserted = await db
      .insert(songs)
      .values(rows.map((row) => ({ ...base, ...row })))
      .returning({ id: songs.id, slug: songs.slug });
    for (const row of inserted) ids.set(row.slug, row.id);
    await db
      .update(songs)
      .set({ parentSongId: ids.get("island-reggae") ?? null })
      .where(eq(songs.slug, "island-reggae-extended"));

    const mainId = ids.get("island-reggae") ?? "";
    await db.insert(songCredits).values([
      { songId: mainId, role: "Lyrics", name: "Carl", position: 1 },
      { songId: mainId, role: "Music and production", name: "Daddy Bailando", position: 0 },
    ]);
    await db.insert(platformLinks).values({ songId: mainId, platform: "spotify", url: "https://open.spotify.com/track/x" });
    await db.insert(shortLinks).values({ songId: mainId, code: "abc234" });
    await db.insert(shortLinks).values({ songId: ids.get("secret-draft") ?? "", code: "draft2" });

    const [set] = await db.insert(collections).values({ title: "Singles", slug: "singles" }).returning({ id: collections.id });
    await db.insert(collectionSongs).values([
      { collectionId: set?.id ?? "", songId: mainId },
      { collectionId: set?.id ?? "", songId: ids.get("party-night") ?? "" },
    ]);
  }, 60_000);

  it("loads the song with credits in order, links, short code, video and versions", async () => {
    const lookup = await lookupSongDb(db, "island-reggae");
    expect(lookup.kind).toBe("found");
    if (lookup.kind !== "found") return;
    const { song } = lookup;
    expect(song.credits.map((credit) => credit.role)).toEqual(["Music and production", "Lyrics"]);
    expect(song.platformLinks).toEqual([{ platform: "spotify", url: "https://open.spotify.com/track/x" }]);
    expect(song.shortCode).toBe("abc234");
    expect(song.youtubeId).toBe("abcdefghijk");
    expect(song.isrc).toBe("DE1234567890");
    expect(song.versions.map((version) => version.slug)).toEqual(["island-reggae", "island-reggae-extended"]);
    expect(song.versionCount).toBe(2);
    expect(song.upcoming).toBe(false);
  });

  it("lists the same versions from a version page, original first", async () => {
    const lookup = await lookupSongDb(db, "island-reggae-extended");
    if (lookup.kind !== "found") throw new Error("expected a song");
    expect(lookup.song.versions.map((version) => version.slug)).toEqual(["island-reggae", "island-reggae-extended"]);
    expect(lookup.song.versionLabel).toBe("Extended");
  });

  it("separates an unpublished song from a removed one (FR-SONG-14)", async () => {
    expect((await lookupSongDb(db, "secret-draft")).kind).toBe("unavailable");
    expect((await lookupSongDb(db, "never-existed")).kind).toBe("removed");
  });

  it("marks a published song with a future release date as upcoming (FR-SONG-15)", async () => {
    const lookup = await lookupSongDb(db, "next-summer");
    if (lookup.kind !== "found") throw new Error("expected a song");
    expect(lookup.song.upcoming).toBe(true);
    expect(lookup.song.releaseAt).not.toBeNull();
  });

  it("offers six related songs at most: same style or collection, not itself, its versions or drafts (FR-SONG-10)", async () => {
    const lookup = await lookupSongDb(db, "island-reggae");
    if (lookup.kind !== "found") throw new Error("expected a song");
    const related = await relatedSongsDb(db, lookup.song);
    const slugs = related.map((song) => song.slug);
    expect(slugs).toContain("reggae-two");
    expect(slugs).toContain("party-night"); // same collection, other style
    expect(slugs).not.toContain("island-reggae");
    expect(slugs).not.toContain("island-reggae-extended");
    expect(slugs).not.toContain("secret-draft");
    expect(slugs).not.toContain("disco-fever");
    expect(related.length).toBeLessThanOrEqual(6);
    // The collection song comes first.
    expect(slugs[0]).toBe("party-night");
  });

  it("resolves a short code, counts the visit with its source and ignores drafts (PRD section 8)", async () => {
    expect(await resolveShortLink("abc234", "qr", db)).toBe("island-reggae");
    expect(await resolveShortLink("ABC234", "radio", db)).toBe("island-reggae");
    const [link] = await db.select().from(shortLinks).where(eq(shortLinks.code, "abc234"));
    expect(link?.visits).toBe(2);
    const visits = await db.select().from(shortLinkVisits).where(eq(shortLinkVisits.shortLinkId, link?.id ?? ""));
    expect(visits.map((visit) => visit.source).sort()).toEqual(["qr", "radio"]);

    expect(await resolveShortLink("draft2", "other", db)).toBeNull();
    expect(await resolveShortLink("nope99", "other", db)).toBeNull();
    expect(await resolveShortLink("bad code!", "other", db)).toBeNull();
  });
});

describe("short link sources", () => {
  it("accepts qr, radio and youtube and treats anything else as other", () => {
    expect(parseShortLinkSource("qr")).toBe("qr");
    expect(parseShortLinkSource("YouTube")).toBe("youtube");
    expect(parseShortLinkSource("facebook")).toBe("other");
    expect(parseShortLinkSource(null)).toBe("other");
  });
});

describe("song page search engine data (FR-SONG-12, FR-SONG-13)", () => {
  const song = { ...sampleSongDetail(SAMPLE_SONGS[0]!), isrc: "DE1234567890", releaseAt: "2026-03-05T10:00:00.000Z" };

  it("writes the length as an ISO duration", () => {
    expect(isoDuration(200)).toBe("PT3M20S");
    expect(isoDuration(60)).toBe("PT1M0S");
  });

  it("builds music recording data with the ISRC only when there is one", () => {
    const data = songJsonLd(song, { url: "https://example.com/songs/x", image: "https://example.com/i.jpg" });
    expect(data).toMatchObject({
      "@type": "MusicRecording",
      name: "Sample Song 1",
      duration: "PT3M20S",
      datePublished: "2026-03-05",
      isrcCode: "DE1234567890",
      byArtist: { name: "Daddy Bailando" },
    });
    expect(songJsonLd({ ...song, isrc: null }, { url: "u", image: "i" })).not.toHaveProperty("isrcCode");
  });

  it("keeps a title from closing the script tag", () => {
    const text = jsonLdString({ name: "</script><script>alert(1)</script>" });
    expect(text).not.toContain("</script>");
    expect(JSON.parse(text)).toEqual({ name: "</script><script>alert(1)</script>" });
  });

  it("builds addresses with the language prefix and a generated share card without a cover", () => {
    expect(localePath("en", "/songs/x")).toBe("/songs/x");
    expect(localePath("de", "/songs/x")).toBe("/de/songs/x");
    expect(absoluteUrl("https://example.com/", "/s/abc")).toBe("https://example.com/s/abc");
    expect(shareImageUrl("https://example.com", { slug: "x", coverKey: null })).toBe("https://example.com/api/og/x");
    expect(shareImageUrl("https://example.com", { slug: "x", coverKey: "covers/1" })).toMatch(/covers\/1-og\.jpg$/);
  });
});
