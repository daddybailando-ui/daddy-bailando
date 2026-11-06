import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { shortLinks, songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { songInputSchema } from "@/lib/validation/song";
import { PublishBlockedError } from "./publish";
import { bulkAction, createSong, setStatus, updateSong } from "./songs-admin";

const actor = { email: "carl@example.com" };

function input(title: string, extra: Record<string, unknown> = {}) {
  return songInputSchema.parse({ title, style: "Reggae", ...extra });
}

describe("song admin rules", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);

  it("creates drafts with a catalogue id, unique slug and short link", async () => {
    const first = await createSong(db, actor, input("Hello Sunshine"));
    const second = await createSong(db, actor, input("Hello Sunshine", { versionLabel: "Tropical Edit" }));
    expect(first.catalogueId).toBe("DB-001");
    expect(second.catalogueId).toBe("DB-002");
    expect(first.slug).toBe("hello-sunshine");
    expect(second.slug).toBe("hello-sunshine-tropical-edit");
    expect(first.status).toBe("draft");
    const [link] = await db.select().from(shortLinks).where(eq(shortLinks.songId, first.id));
    expect(link?.code).toHaveLength(6);
  });

  it("blocks publishing until files and rights are in place (FR-ADM-04)", async () => {
    const song = await createSong(db, actor, input("Mama Loves Mambo"));
    await expect(setStatus(db, actor, song.id, "published")).rejects.toBeInstanceOf(PublishBlockedError);

    await db
      .update(songs)
      .set({
        lengthSeconds: 200,
        coverKey: "covers/x",
        streamKey: "songs/x/stream.m4a",
        previewKey: "songs/x/preview.m4a",
        peaksKey: "songs/x/peaks.json",
        rightsDocumentKey: "rights/x.pdf",
      })
      .where(eq(songs.id, song.id));

    // Still blocked: Rights confirmed is not ticked.
    await expect(setStatus(db, actor, song.id, "published")).rejects.toMatchObject({
      blockers: ["rights_confirmed"],
    });

    await updateSong(db, actor, song.id, input("Mama Loves Mambo", { rightsConfirmed: true }));
    const published = await setStatus(db, actor, song.id, "published");
    expect(published.status).toBe("published");
  });

  it("bulk publish reports each song and never stops at one failure", async () => {
    const a = await createSong(db, actor, input("Bulk A"));
    const results = await bulkAction(db, actor, [a.id], "publish");
    expect(results[0]?.ok).toBe(false);
    expect(results[0]?.blockers).toContain("stream_copy");
    expect(results[0]?.blockers).not.toContain("cover");
  });

  it("keeps a single featured release", async () => {
    const a = await createSong(db, actor, input("Feat A"));
    const b = await createSong(db, actor, input("Feat B"));
    await bulkAction(db, actor, [a.id], "feature");
    await bulkAction(db, actor, [b.id], "feature");
    const featured = await db.select().from(songs).where(eq(songs.featured, true));
    expect(featured.map((row) => row.id)).toEqual([b.id]);
  });
});
