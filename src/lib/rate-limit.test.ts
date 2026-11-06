import { afterEach, describe, expect, it, vi } from "vitest";
import { isRateLimited } from "./rate-limit";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("rate limits (PRD section 15)", () => {
  it("counts in memory when Upstash is not configured", async () => {
    const key = `memory-${Math.random()}`;
    expect(await isRateLimited(key, 2)).toBe(false);
    expect(await isRateLimited(key, 2)).toBe(false);
    expect(await isRateLimited(key, 2)).toBe(true);
  });

  it("uses the shared count from Upstash when it answers", async () => {
    vi.stubEnv("UPSTASH_REDIS_URL", "https://redis.example.com");
    vi.stubEnv("UPSTASH_REDIS_TOKEN", "secret");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ result: 7 }, { result: 1 }]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await isRateLimited("shared", 5)).toBe(true);
    expect(await isRateLimited("shared", 10)).toBe(false);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://redis.example.com/pipeline");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
  });

  it("falls back to memory when Upstash fails", async () => {
    vi.stubEnv("UPSTASH_REDIS_URL", "https://redis.example.com");
    vi.stubEnv("UPSTASH_REDIS_TOKEN", "secret");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    const key = `fallback-${Math.random()}`;
    expect(await isRateLimited(key, 1)).toBe(false);
    expect(await isRateLimited(key, 1)).toBe(true);
  });
});
