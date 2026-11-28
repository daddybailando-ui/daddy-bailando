import { describe, expect, it } from "vitest";
import { clearPending, loadPending, parsePending, PENDING_KEY, PENDING_TTL_MS, savePending } from "./pending";
import { safeNextPath, signInPath } from "./next";
import type { SongSummary } from "@/lib/types";

const song = {
  id: "2c0f4e9a-0000-4000-8000-000000000001",
  slug: "busy-busy-bee",
  title: "Busy Busy Bee",
  priceCents: 149,
  formats: ["m4a", "mp3"],
} as unknown as SongSummary;

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("pending sign-in action", () => {
  it("remembers a buy with its format and gives it back", () => {
    const storage = memoryStorage();
    savePending({ type: "buy", song, format: "mp3" }, storage, 1000);
    expect(loadPending(storage, 2000)).toMatchObject({ type: "buy", format: "mp3", song: { id: song.id } });
    clearPending(storage);
    expect(loadPending(storage, 2000)).toBeNull();
  });

  it("forgets an attempt after 15 minutes", () => {
    const storage = memoryStorage();
    savePending({ type: "playlist", song }, storage, 1000);
    expect(loadPending(storage, 1000 + PENDING_TTL_MS)).not.toBeNull();
    expect(loadPending(storage, 1001 + PENDING_TTL_MS)).toBeNull();
  });

  it("ignores broken or foreign data", () => {
    expect(parsePending("not json", 1)).toBeNull();
    expect(parsePending(JSON.stringify({ savedAt: 1, action: { type: "delete-everything", song } }), 2)).toBeNull();
    expect(parsePending(JSON.stringify({ savedAt: 1, action: { type: "play", song: { id: 5 } } }), 2)).toBeNull();
    const storage = memoryStorage();
    storage.setItem(PENDING_KEY, "{}");
    expect(loadPending(storage)).toBeNull();
  });

  it("drops a format it does not know", () => {
    const raw = JSON.stringify({ savedAt: 1, action: { type: "buy", song, format: "exe" } });
    expect(parsePending(raw, 2)).toEqual({ type: "buy", song });
  });

  it("restores multi-song purchases with their selected formats", () => {
    const secondSong = { ...song, id: "2c0f4e9a-0000-4000-8000-000000000002", slug: "sunny-song", title: "Sunny Song" };
    const items = [
      { song, format: "m4a" },
      { song: secondSong, format: "mp3" },
    ];
    const raw = JSON.stringify({ savedAt: 1000, action: { type: "buy-many", items } });

    expect(parsePending(raw, 2000)).toEqual({ type: "buy-many", items });
  });

  it("preserves whether the pending multi-song action came from the cart", () => {
    const raw = JSON.stringify({ savedAt: 1000, action: { type: "buy-many", items: [{ song, format: "m4a" }], source: "cart" } });
    expect(parsePending(raw, 2000)).toEqual({ type: "buy-many", items: [{ song, format: "m4a" }], source: "cart" });
  });

  it("rejects duplicated songs and unsupported formats in multi-song purchases", () => {
    const duplicated = [{ song, format: "m4a" }, { song, format: "mp3" }];
    const unsupported = [{ song, format: "wav" }];

    expect(parsePending(JSON.stringify({ savedAt: 1000, action: { type: "buy-many", items: duplicated } }), 2000)).toBeNull();
    expect(parsePending(JSON.stringify({ savedAt: 1000, action: { type: "buy-many", items: unsupported } }), 2000)).toBeNull();
  });
});

describe("return address after sign-in", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/de/account/orders?x=1")).toBe("/de/account/orders?x=1");
  });

  it("refuses anything that could leave the site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil", "/%2fevil.example", "javascript:alert(1)", "", null, undefined]) {
      expect(safeNextPath(bad)).toBe("/");
    }
    expect(safeNextPath("//evil", "/account")).toBe("/account");
  });

  it("builds a sign-in address that carries the page to return to", () => {
    expect(signInPath("/account/playlists")).toBe("/signin?next=%2Faccount%2Fplaylists");
    expect(signInPath("//evil.example", "/de")).toBe("/de/signin?next=%2F");
  });
});
