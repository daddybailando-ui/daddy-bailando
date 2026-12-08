import { describe, expect, it } from "vitest";
import { buyableFormats, downloadKey, selectAlbumDownloadFormats } from "./album-formats";

describe("download formats (FR-SHOP-15)", () => {
  it("lists only formats that have a download file", () => {
    expect(buyableFormats(["m4a", "mp3", "wav"], { m4a: "masters/a.m4a" })).toEqual(["m4a"]);
    expect(buyableFormats(["m4a", "mp3"], {})).toEqual([]);
    expect(buyableFormats(["m4a", "mp3"], {}, "songs/1/original.m4a")).toEqual(["m4a"]);
    expect(downloadKey({ formats: ["m4a", "mp3"], masterKeys: {}, originalKey: "songs/1/original.m4a" }, "m4a")).toBe(
      "songs/1/original.m4a",
    );
    expect(downloadKey({ formats: ["m4a", "mp3"], masterKeys: {}, originalKey: "songs/1/original.m4a" }, "mp3")).toBeUndefined();
  });

  it("rejects an album when any track is missing a download file", () => {
    expect(
      selectAlbumDownloadFormats([
        { formats: ["m4a"], masterKeys: { m4a: "a.m4a" } },
        { formats: ["m4a", "mp3"], masterKeys: {} },
      ]),
    ).toBeNull();
  });
});
