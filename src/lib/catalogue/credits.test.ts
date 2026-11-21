import { describe, expect, it } from "vitest";
import { songInputSchema } from "@/lib/validation/song";
import { catalogueCredits } from "./credits";

describe("catalogue credits (FR-SONG-09)", () => {
  it("uses Carl's production line and leaves Karl-Heinz Mohr out", () => {
    expect(catalogueCredits({ lyric: "Karl-Heinz Mohr" })).toEqual([
      { role: "Artist", name: "Daddy Bailando" },
      { role: "Music and Production", name: "Carl Bausch Music" },
      { role: "Producer", name: "Carl Bausch" },
    ]);
  });

  it("rejects Karl-Heinz Mohr in any role other than Composer", () => {
    const parsed = songInputSchema.safeParse({
      title: "Cook and Easy",
      style: "Reggae",
      credits: [{ role: "Producer", name: "Karl-Heinz Mohr" }],
    });
    expect(parsed.success).toBe(false);
  });

  it("keeps a different lyrics credit", () => {
    expect(catalogueCredits({ lyric: "Wayne Kinnersley" }).at(-1)).toEqual({
      role: "Lyrics",
      name: "Wayne Kinnersley",
    });
  });
});
