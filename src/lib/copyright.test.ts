import { describe, expect, it } from "vitest";
import { COPYRIGHT_START_YEAR, copyrightYearText } from "./copyright";

describe("footer copyright year (FR-FOOT, decision 82)", () => {
  it("shows 2026 alone in the first year", () => {
    expect(copyrightYearText(new Date(2026, 0, 1))).toBe("2026");
    expect(copyrightYearText(new Date(2026, 11, 31))).toBe(String(COPYRIGHT_START_YEAR));
  });

  it("adds the current year after 2026 without a manual edit", () => {
    expect(copyrightYearText(new Date(2027, 0, 1))).toBe("2026-2027");
    expect(copyrightYearText(new Date(2028, 5, 15))).toBe("2026-2028");
  });
});
