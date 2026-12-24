import { describe, expect, it } from "vitest";
import { songDisplayTitle } from "./song-label";

describe("songDisplayTitle", () => {
  it("does not append a version label already included in the title", () => {
    expect(songDisplayTitle("Aloha in Hawaii (Maui Dreams Edit)", "(Maui Dreams Edit)")).toBe(
      "Aloha in Hawaii (Maui Dreams Edit)",
    );
  });

  it("adds a version label once when it is not already in the title", () => {
    expect(songDisplayTitle("Aloha in Hawaii", "Maui Dreams Edit")).toBe(
      "Aloha in Hawaii (Maui Dreams Edit)",
    );
  });

  it("preserves parentheses inside a version label", () => {
    expect(songDisplayTitle("Island Song", "Live (Acoustic)")).toBe("Island Song (Live (Acoustic))");
    expect(songDisplayTitle("Island Song", "(Live (Acoustic))")).toBe("Island Song (Live (Acoustic))");
  });
});
