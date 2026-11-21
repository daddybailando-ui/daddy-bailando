import { describe, expect, it } from "vitest";
import { emailOtpType, emailTokenHash, localeOf, signInConfirmPath, signInErrorPath } from "./callback";

describe("sign-in link return (FR-ACC-01)", () => {
  it("resolves the destination locale with an English fallback", () => {
    expect(localeOf("/account")).toBe("en");
    expect(localeOf("/de/account")).toBe("de");
    expect(localeOf("/es/stations/example")).toBe("es");
    expect(localeOf("/fr/stations/example")).toBe("fr");
  });

  it("sends a rejected link back to sign-in", () => {
    expect(signInErrorPath("/account")).toBe("/signin?error=callback&next=%2Faccount");
    expect(signInErrorPath("/fr/stations/example")).toBe(
      "/fr/signin?error=callback&next=%2Ffr%2Fstations%2Fexample",
    );
    expect(signInErrorPath("/de/account")).toBe("/de/signin?error=callback&next=%2Fde%2Faccount");
    expect(signInErrorPath("/admin")).toBe("/admin/login?error=callback");
    expect(signInErrorPath("https://evil.example")).toBe("/signin?error=callback&next=%2F");
  });

  it("keeps the email token on the sign-in page until the visitor continues", () => {
    expect(signInConfirmPath("/account", "abcdefghijklmnop", "magiclink")).toBe(
      "/signin?token_hash=abcdefghijklmnop&type=magiclink&next=%2Faccount",
    );
  });

  it("accepts an email link type and rejects anything else", () => {
    expect(emailOtpType("magiclink")).toBe("magiclink");
    expect(emailOtpType("sms")).toBeNull();
    expect(emailTokenHash("abcdefghijklmnop")).toBe("abcdefghijklmnop");
    expect(emailTokenHash("short")).toBeNull();
  });
});
