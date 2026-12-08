import { describe, expect, it } from "vitest";
import { PRESS_KIT_FILENAME, formatPressKitSongList, pressKitReadme } from "./press-kit";

describe("press kit ZIP contents (FR-ABOUT-05)", () => {
  it("uses a filename without a date", () => {
    expect(PRESS_KIT_FILENAME).toBe("daddy-bailando-press-kit.zip");
    expect(PRESS_KIT_FILENAME).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("lists catalogue id and title, sorted by catalogue id", () => {
    const text = formatPressKitSongList(
      [
        { catalogueId: "DB-002", title: "Second" },
        { catalogueId: "DB-001", title: "First" },
      ],
      "empty",
    );
    expect(text).toBe("Catalogue id\tTitle\nDB-001\tFirst\nDB-002\tSecond");
  });

  it("falls back to the empty note when there are no songs", () => {
    expect(formatPressKitSongList([], "See the Songs page.")).toBe("See the Songs page.");
  });

  it("keeps the version date inside the README, not the filename", () => {
    const readme = pressKitReadme({
      bio: "Biography.",
      contactEmail: "music@carlbausch.com",
      siteUrl: "https://www.daddybailando.com",
      versionDate: "2026-12-06",
      assetsNote: "Portraits come later.",
    });
    expect(readme).toContain("Version date: 2026-12-06");
    expect(readme).toContain("music@carlbausch.com");
    expect(readme).toContain("Portraits come later.");
  });
});
