import { describe, expect, it } from "vitest";
import { isAlbumCollection, SINGLES_COLLECTION_SLUG, withAlbumCover } from "./singles";

describe("singles and albums", () => {
  it("treats only the singles collection as not an album", () => {
    expect(isAlbumCollection(SINGLES_COLLECTION_SLUG)).toBe(false);
    expect(isAlbumCollection("bailando-27-daddy-bailando-2026")).toBe(true);
  });

  it("shows the album cover on a track without replacing the rest of the song", () => {
    const [track] = withAlbumCover("covers/album", [
      { id: "song-1", coverKey: "covers/single", slug: "dynamite" },
    ]);
    expect(track).toEqual({ id: "song-1", coverKey: "covers/album", slug: "dynamite" });
  });

  it("keeps each track cover when the album has none", () => {
    const tracks = withAlbumCover(null, [{ coverKey: "covers/single" }]);
    expect(tracks).toEqual([{ coverKey: "covers/single" }]);
  });
});
