import { describe, expect, it } from "vitest";
import { foldSongTitle, genreFromAudioTag, titleFromAudioFileName } from "./audio-genre";

describe("genreFromAudioTag", () => {
  it("keeps the words and drops only a trailing comma", () => {
    expect(genreFromAudioTag("Reggae, Pop,")).toBe("Reggae, Pop");
    expect(genreFromAudioTag("Reggae, Pop, ")).toBe("Reggae, Pop");
    expect(genreFromAudioTag("Reggae, Lovesong, ")).toBe("Reggae, Lovesong");
    expect(genreFromAudioTag("Reggae, Country,")).toBe("Reggae, Country");
  });

  it("does not treat the hyphen as optional", () => {
    expect(genreFromAudioTag("Feel-Good Music")).toBe("Feel-Good Music");
    expect(genreFromAudioTag("Feel Good Music")).toBe("Feel Good Music");
  });

  it("returns nothing when the tag is empty", () => {
    expect(genreFromAudioTag("")).toBeNull();
    expect(genreFromAudioTag("   , ")).toBeNull();
    expect(genreFromAudioTag(null)).toBeNull();
  });
});

describe("title matching", () => {
  it("drops a track number and ignores capital letters", () => {
    expect(titleFromAudioFileName("18. Ding ding dong, this is my song (Neuafnahme 27).m4a")).toBe(
      "Ding ding dong, this is my song (Neuafnahme 27)",
    );
    expect(foldSongTitle("Let’s Dance, Reggae (Reggae Edit)")).toBe(foldSongTitle("Let's Dance, Reggae (Reggae Edit)"));
  });
});
