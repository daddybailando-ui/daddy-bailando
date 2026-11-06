/**
 * Rate limiter for public routes (PRD section 15). With Upstash Redis configured
 * (`UPSTASH_REDIS_URL` and `UPSTASH_REDIS_TOKEN`) the counts are shared by every server
 * instance; otherwise, or if Upstash cannot be reached, an in-memory counter per process is used so
 * a failing limiter never takes the site down.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

function memoryLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    if (buckets.size > 5000) buckets.clear();
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}

/** One INCR plus an EXPIRE that only sets the window on the first hit, in a single round trip. */
async function upstashCount(key: string, windowMs: number): Promise<number | null> {
  const url = process.env.UPSTASH_REDIS_URL;
  const token = process.env.UPSTASH_REDIS_TOKEN;
  if (!url || !token) return null;
  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", key],
        ["PEXPIRE", key, String(windowMs), "NX"],
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Array<{ result?: unknown }>;
    const count = body[0]?.result;
    return typeof count === "number" ? count : null;
  } catch {
    return null;
  }
}

/** Returns true when the caller is over the limit. */
export async function isRateLimited(key: string, limit: number, windowMs = 60_000): Promise<boolean> {
  const shared = await upstashCount(`rl:${key}`, windowMs);
  if (shared !== null) return shared > limit;
  return memoryLimited(key, limit, windowMs);
}

/** First address from the proxy header; falls back to a shared bucket when there is none. */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "local";
}
