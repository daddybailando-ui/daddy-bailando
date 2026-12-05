import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, originOf, securityHeaders } from "./headers";

describe("security headers (PRD section 15)", () => {
  it("closes down everything except named services", () => {
    const csp = contentSecurityPolicy({ isDev: false, mediaOrigin: "https://media.example.com" });
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("frame-src https://www.youtube-nocookie.com");
    expect(csp).toContain("img-src 'self' data: blob: https://media.example.com");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("allows Plausible only when it is configured", () => {
    expect(contentSecurityPolicy({ isDev: false })).not.toContain("plausible");
    expect(contentSecurityPolicy({ isDev: false, plausibleHost: "https://plausible.io" })).toContain("https://plausible.io");
  });

  it("allows signed uploads only to the configured R2 endpoint", () => {
    const csp = contentSecurityPolicy({
      isDev: false,
      r2Origin: "https://private-bucket.account.r2.cloudflarestorage.com",
    });
    const connect = csp.split("; ").find((directive) => directive.startsWith("connect-src "));
    expect(connect).toContain("https://private-bucket.account.r2.cloudflarestorage.com");
    expect(connect).not.toContain("https://*.r2.cloudflarestorage.com");
  });

  it("allows eval and sockets only in development", () => {
    const csp = contentSecurityPolicy({ isDev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("ws:");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("sends HSTS in production only", () => {
    const names = (isDev: boolean) => securityHeaders({ isDev }).map((header) => header.key);
    expect(names(false)).toContain("Strict-Transport-Security");
    expect(names(true)).not.toContain("Strict-Transport-Security");
  });

  it("keeps a private test link out of search results", () => {
    const keys = (noindex: boolean) => securityHeaders({ isDev: false, noindex }).map((header) => header.key);
    expect(keys(true)).toContain("X-Robots-Tag");
    expect(keys(false)).not.toContain("X-Robots-Tag");
  });

  it("reduces addresses to origins and ignores bad ones", () => {
    expect(originOf("https://cdn.example.com/media/")).toBe("https://cdn.example.com");
    expect(originOf("not a url")).toBeUndefined();
    expect(originOf(undefined)).toBeUndefined();
  });
});
