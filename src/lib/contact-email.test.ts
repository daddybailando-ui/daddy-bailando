import { describe, expect, it } from "vitest";
import { normalizeContactEmail } from "./contact-email";

describe("normalizeContactEmail (FR-CONT-06)", () => {
  it("lowercases the domain and leaves the local part", () => {
    expect(normalizeContactEmail("music@Carlbausch.com")).toBe("music@carlbausch.com");
    expect(normalizeContactEmail(" music@CARLBAUSCH.COM ")).toBe("music@carlbausch.com");
  });

  it("returns null for empty values", () => {
    expect(normalizeContactEmail(null)).toBeNull();
    expect(normalizeContactEmail("")).toBeNull();
    expect(normalizeContactEmail("   ")).toBeNull();
  });
});
