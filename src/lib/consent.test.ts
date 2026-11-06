import { describe, expect, it } from "vitest";
import { consentCookie, parseConsent } from "./consent";

describe("cookie choice (PRD section 15)", () => {
  it("reads the choice from the cookie header", () => {
    expect(parseConsent("a=1; db_consent=accepted; b=2")).toBe("accepted");
    expect(parseConsent("db_consent=rejected")).toBe("rejected");
  });

  it("treats a missing or odd value as undecided", () => {
    expect(parseConsent("")).toBeNull();
    expect(parseConsent("db_consent=maybe")).toBeNull();
    expect(parseConsent("other=accepted")).toBeNull();
  });

  it("writes a first-party cookie that lasts about six months", () => {
    const cookie = consentCookie("accepted");
    expect(cookie).toContain("db_consent=accepted");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${180 * 24 * 60 * 60}`);
  });
});
