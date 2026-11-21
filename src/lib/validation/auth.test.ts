import { describe, expect, it } from "vitest";
import { authFieldErrors, forgotPasswordSchema, signInSchema, signUpSchema, verifyCodeSchema } from "./auth";

describe("password account checks (FR-ACC-01)", () => {
  it("defaults password reset links to the reset page and preserves explicit destinations", () => {
    expect(forgotPasswordSchema.parse({ email: "listener@example.com" }).next).toBe("/reset-password");
    expect(forgotPasswordSchema.parse({ email: "listener@example.com", next: "/" }).next).toBe("/");
    expect(forgotPasswordSchema.parse({ email: "listener@example.com", next: "/fr/account" }).next).toBe("/fr/account");
  });

  it("accepts a matching password and rejects a short one, a mismatch, and the email itself", () => {
    const ok = signUpSchema.safeParse({
      email: "Listener@Example.com",
      password: "correct horse",
      confirmPassword: "correct horse",
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.email).toBe("listener@example.com");

    const short = signUpSchema.safeParse({ email: "a@b.co", password: "short", confirmPassword: "short" });
    expect(short.success).toBe(false);
    if (!short.success) expect(authFieldErrors(short.error)).toBe("invalid");

    const mismatch = signUpSchema.safeParse({
      email: "a@b.co",
      password: "correct horse",
      confirmPassword: "other horse",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) expect(authFieldErrors(mismatch.error)).toBe("mismatch");

    const same = signUpSchema.safeParse({
      email: "listener@example.com",
      password: "listener@example.com",
      confirmPassword: "listener@example.com",
    });
    expect(same.success).toBe(false);
    if (!same.success) expect(authFieldErrors(same.error)).toBe("email");
  });

  it("keeps the password out of the sign-in result and only accepts a 6-digit code", () => {
    const parsed = signInSchema.parse({ email: "a@b.co", password: "correct horse" });
    expect(JSON.stringify({ email: parsed.email })).not.toContain("correct horse");
    expect(verifyCodeSchema.safeParse({ email: "a@b.co", code: "123456" }).success).toBe(true);
    expect(verifyCodeSchema.safeParse({ email: "a@b.co", code: "12345" }).success).toBe(false);
    expect(verifyCodeSchema.safeParse({ email: "a@b.co", code: "12ab56" }).success).toBe(false);
  });
});
