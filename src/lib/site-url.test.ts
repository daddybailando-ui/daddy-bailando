import { describe, expect, it } from "vitest";
import {
  LOCAL_SITE_URL,
  PUBLIC_HOST_REDIRECTS,
  PUBLIC_SITE_URL,
  publicOrigin,
  resolveSiteUrl,
} from "./site-url";

describe("public site URL (FR-SONG-06, decision 77)", () => {
  it("defaults to localhost when SITE_URL is missing", () => {
    expect(resolveSiteUrl(undefined)).toBe(LOCAL_SITE_URL);
    expect(resolveSiteUrl("")).toBe(LOCAL_SITE_URL);
    expect(resolveSiteUrl("not a url")).toBe(LOCAL_SITE_URL);
  });

  it("keeps local and preview addresses", () => {
    expect(resolveSiteUrl("http://localhost:3000/")).toBe("http://localhost:3000");
    expect(resolveSiteUrl("https://daddy-bailando-git-shop.vercel.app")).toBe(
      "https://daddy-bailando-git-shop.vercel.app",
    );
  });

  it("canonicalises the live domain, apex and the Vercel production alias", () => {
    expect(resolveSiteUrl("https://www.daddybailando.com/")).toBe(PUBLIC_SITE_URL);
    expect(resolveSiteUrl("https://daddybailando.com")).toBe(PUBLIC_SITE_URL);
    expect(resolveSiteUrl("https://daddy-bailando.vercel.app")).toBe(PUBLIC_SITE_URL);
  });

  it("maps production request origins for auth emails", () => {
    expect(publicOrigin(new Request("https://daddybailando.com/api/auth/signup"))).toBe(PUBLIC_SITE_URL);
    expect(publicOrigin(new Request("https://daddy-bailando.vercel.app/api/auth/signup"))).toBe(PUBLIC_SITE_URL);
    expect(publicOrigin(new Request("https://example.com/api/auth/signup"))).toBe("https://example.com");
  });

  it("redirects the apex and the Vercel production host to the public origin", () => {
    const hosts = PUBLIC_HOST_REDIRECTS.map((entry) => entry.has[0]?.value);
    expect(hosts).toContain("daddybailando.com");
    expect(hosts).toContain("daddy-bailando.vercel.app");
    expect(PUBLIC_HOST_REDIRECTS.every((entry) => entry.destination.startsWith(PUBLIC_SITE_URL))).toBe(true);
    expect(PUBLIC_HOST_REDIRECTS.every((entry) => entry.permanent)).toBe(true);
  });
});
