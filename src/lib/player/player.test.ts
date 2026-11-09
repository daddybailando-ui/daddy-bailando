import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { playEvents, songs } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { SAMPLE_SONGS } from "@/lib/sample-data";
import { PlayCounter, playThreshold } from "./play-counter";
import { parsePeaksFile, resamplePeaks, samplePeaks } from "./peaks";
import { addToEnd, nextIndex, playNext, previousIndex, removeAt, replaceQueue } from "./queue";
import { buildSampleWav, isSampleSongId } from "./sample-audio";
import { clampPreviewPosition, previewReachedEnd } from "./preview-limit";
import { recordPlay, resolveStream } from "./stream";

const [a, b, c] = SAMPLE_SONGS;
if (!a || !b || !c) throw new Error("sample songs missing");

describe("preview limit", () => {
  it("keeps a preview inside 30 seconds and leaves a full song alone", () => {
    expect(clampPreviewPosition(true, 45)).toBe(30);
    expect(clampPreviewPosition(true, -2)).toBe(0);
    expect(clampPreviewPosition(false, 200)).toBe(200);
    expect(previewReachedEnd(true, 30)).toBe(true);
    expect(previewReachedEnd(true, 29.9)).toBe(false);
    expect(previewReachedEnd(false, 200)).toBe(false);
  });
});

describe("queue rules (FR-PLAY-05)", () => {
  it("keeps an album name that was queued with the song", () => {
    const album = { ...a, albumTitle: "Bailando 27" };
    const state = replaceQueue([album], a.id);
    expect(state.items[0]?.albumTitle).toBe("Bailando 27");
    expect(state.items[0]?.coverKey).toBe(a.coverKey);
  });

  it("queues the whole list in order and starts at the chosen song", () => {
    const state = replaceQueue(SAMPLE_SONGS, c.id);
    expect(state.items).toHaveLength(SAMPLE_SONGS.length);
    expect(state.items[state.index]?.id).toBe(c.id);
  });

  it("skips upcoming songs and ignores unknown ids", () => {
    const upcoming = { ...b, upcoming: true };
    expect(replaceQueue([a, upcoming, c], a.id).items.map((s) => s.id)).toEqual([a.id, c.id]);
    expect(replaceQueue([a], "nope").items).toHaveLength(0);
  });

  it("adds to the end and plays next directly after the current song", () => {
    let state = replaceQueue([a, b], a.id);
    state = addToEnd(state, c);
    expect(state.items.map((s) => s.id)).toEqual([a.id, b.id, c.id]);
    state = playNext(state, c);
    expect(state.items.map((s) => s.id)).toEqual([a.id, c.id, b.id, c.id]);
    expect(state.index).toBe(0);
  });

  it("starts an empty queue with the added song as current", () => {
    const state = addToEnd({ items: [], index: -1 }, a);
    expect(state).toEqual({ items: [a], index: 0 });
  });

  it("removes entries before the current song without losing the current song", () => {
    const state = replaceQueue([a, b, c], c.id);
    const next = removeAt(state, 0);
    expect(next.items[next.index]?.id).toBe(c.id);
    expect(removeAt(state, state.index)).toBe(state);
  });

  it("moves on, repeats the whole queue and stops at the end", () => {
    const state = replaceQueue([a, b], b.id);
    expect(nextIndex(state, { repeat: "off", shuffle: false })).toBeNull();
    expect(nextIndex(state, { repeat: "all", shuffle: false })).toBe(0);
    expect(nextIndex(replaceQueue([a, b], a.id), { repeat: "off", shuffle: false })).toBe(1);
  });

  it("shuffle never picks the current song when there are others", () => {
    const state = replaceQueue([a, b, c], b.id);
    for (const value of [0, 0.3, 0.6, 0.99]) {
      expect(nextIndex(state, { repeat: "off", shuffle: true, random: () => value })).not.toBe(1);
    }
  });

  it("goes to the previous song and restarts the first one", () => {
    expect(previousIndex(replaceQueue([a, b, c], c.id), "off")).toBe(1);
    expect(previousIndex(replaceQueue([a, b, c], a.id), "off")).toBe(0);
    expect(previousIndex(replaceQueue([a, b, c], a.id), "all")).toBe(2);
  });
});

describe("play counting (FR-PLAY-07)", () => {
  it("counts after 30 heard seconds, once", () => {
    const counter = new PlayCounter(200, false);
    let counted = 0;
    for (let t = 0; t <= 40; t += 0.5) if (counter.tick(t)) counted += 1;
    expect(counted).toBe(1);
    expect(counter.heardSeconds).toBeGreaterThanOrEqual(30);
  });

  it("does not count a jump forward as listening", () => {
    const counter = new PlayCounter(200, false);
    counter.tick(0);
    counter.tick(1);
    counter.tick(120);
    expect(counter.heardSeconds).toBeCloseTo(1);
    counter.breakContinuity();
    counter.tick(150);
    expect(counter.heardSeconds).toBeCloseTo(1);
  });

  it("counts a short preview at 80 percent", () => {
    expect(playThreshold(30, true)).toBeCloseTo(24);
    expect(playThreshold(30, false)).toBe(30);
    expect(playThreshold(60, true)).toBe(30);
    const counter = new PlayCounter(30, true);
    let counted = false;
    for (let t = 0; t <= 25; t += 0.5) counted = counter.tick(t) || counted;
    expect(counted).toBe(true);
  });
});

describe("peaks and sample audio", () => {
  it("resamples to the requested number of bars", () => {
    const bars = resamplePeaks([0.1, 0.9, 0.2, 0.4], 2);
    expect(bars).toEqual([0.9, 0.4]);
    expect(resamplePeaks([], 3)).toEqual([0, 0, 0]);
    expect(resamplePeaks([0.5], 4)).toHaveLength(4);
  });

  it("accepts the worker file format and rejects anything else", () => {
    expect(parsePeaksFile({ version: 1, length: 2, peaks: [0.5, 2] })).toEqual([0.5, 1]);
    expect(parsePeaksFile({ peaks: [] })).toBeNull();
    expect(parsePeaksFile("x")).toBeNull();
  });

  it("makes stable sample peaks and a valid WAV", () => {
    expect(samplePeaks("sample-1")).toEqual(samplePeaks("sample-1"));
    expect(samplePeaks("sample-1")).not.toEqual(samplePeaks("sample-2"));
    const wav = buildSampleWav("sample-1");
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe("RIFF");
    expect(isSampleSongId("sample-1")).toBe(true);
    expect(isSampleSongId("../etc/passwd")).toBe(false);
  });
});

describe("stream access and play events (FR-PLAY-06, 07, 09)", () => {
  let db: Db;
  let songId = "";
  let draftId = "";
  const sign = async (key: string, seconds: number) => `https://files.example/${key}?exp=${seconds}`;

  beforeAll(async () => {
    db = await createTestDb();
    const base = { style: "Reggae", lengthSeconds: 200, rightsHolder: "Daddy Bailando" };
    const [published] = await db
      .insert(songs)
      .values({
        ...base,
        slug: "live",
        catalogueId: "DB-001",
        title: "Live",
        status: "published",
        streamKey: "songs/live/stream.m4a",
        previewKey: "songs/live/preview.m4a",
      })
      .returning({ id: songs.id });
    const [draft] = await db
      .insert(songs)
      .values({
        ...base,
        slug: "draft",
        catalogueId: "DB-002",
        title: "Draft",
        streamKey: "songs/draft/stream.m4a",
        previewKey: "songs/draft/preview.m4a",
      })
      .returning({ id: songs.id });
    songId = published?.id ?? "";
    draftId = draft?.id ?? "";
  }, 60_000);

  const deps = (extra: Partial<Parameters<typeof resolveStream>[1]> = {}) => ({
    db,
    mayHearFull: false,
    storageConfigured: true,
    sign,
    ...extra,
  });

  it("serves the full file only when the listener is allowed to hear it", async () => {
    const preview = await resolveStream(songId, deps());
    expect(preview).toMatchObject({ ok: true, preview: true });
    expect(preview.ok && preview.url).toContain("preview.m4a");
    expect(preview.ok && preview.url).not.toContain("stream.m4a");

    const full = await resolveStream(songId, deps({ mayHearFull: true }));
    expect(full).toMatchObject({ ok: true, preview: false });
    expect(full.ok && full.url).toContain("stream.m4a");
    expect(full.ok && full.url).not.toContain("preview.m4a");
  });

  it("signs for 10 minutes", async () => {
    const now = 1_000_000;
    const result = await resolveStream(songId, deps({ now: () => now }));
    expect(result.ok && result.expiresAt).toBe(now + 600_000);
    expect(result.ok && result.url).toContain("exp=600");
  });

  it("never streams drafts, bad ids or unknown songs", async () => {
    expect(await resolveStream(draftId, deps())).toEqual({ ok: false, status: 404 });
    expect(await resolveStream("../../x", deps())).toEqual({ ok: false, status: 404 });
    expect(await resolveStream("00000000-0000-4000-8000-000000000000", deps())).toEqual({
      ok: false,
      status: 404,
    });
  });

  it("reports missing storage and serves sample audio only for sample ids without a database", async () => {
    expect(await resolveStream(songId, deps({ storageConfigured: false }))).toEqual({ ok: false, status: 503 });
    expect(await resolveStream("sample-1", deps({ db: null }))).toMatchObject({ ok: true, format: "wav" });
    expect(await resolveStream(songId, deps({ db: null }))).toEqual({ ok: false, status: 503 });
  });

  it("stores one play per session and song within a minute", async () => {
    const input = { songId, sessionId: "session-abcdef", seconds: 31, source: "library" };
    expect(await recordPlay(db, input)).toBe(true);
    expect(await recordPlay(db, input)).toBe(false);
    expect(await recordPlay(db, { ...input, sessionId: "session-other1" })).toBe(true);
    const rows = await db.select().from(playEvents).where(eq(playEvents.songId, songId));
    expect(rows).toHaveLength(2);
  });

  it("does not store plays for drafts or invalid ids", async () => {
    expect(await recordPlay(db, { songId: draftId, sessionId: "session-abcdef", seconds: 31, source: null })).toBe(false);
    expect(await recordPlay(db, { songId: "nope", sessionId: "session-abcdef", seconds: 31, source: null })).toBe(false);
  });
});
