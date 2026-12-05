/**
 * Security headers (PRD section 15): HTTPS only, a content security policy that allows only the
 * services the site uses, and a few browser switches. Pure functions so next.config.ts and the
 * tests share them. No import of the app code here: next.config.ts loads this file directly.
 */
export type HeaderPair = { key: string; value: string };

type CspOptions = {
  isDev: boolean;
  /** Origins from environment settings, for example the media and Supabase addresses. */
  mediaOrigin?: string;
  supabaseOrigin?: string;
  /** The Cloudflare R2 endpoint used by signed browser uploads. */
  r2Origin?: string;
  /** Plausible script host; analytics stays off when unset. */
  plausibleHost?: string;
  /** Staging and private test links: keep every page out of search results (decision 41). */
  noindex?: boolean;
};

/** Reduces an address to its origin, or undefined when it is empty or not a valid address. */
export function originOf(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

/**
 * The policy. Pages stay static or incrementally rebuilt, so scripts need `'unsafe-inline'` for the
 * Next.js bootstrap code (a nonce would force every page to render on each request); everything
 * else is closed down to our own origin and a short list of named services (decision 33).
 */
export function contentSecurityPolicy(options: CspOptions): string {
  const media = options.mediaOrigin ? [options.mediaOrigin] : [];
  const plausible = options.plausibleHost ? [options.plausibleHost] : [];
  const supabase = options.supabaseOrigin ? [options.supabaseOrigin] : [];
  const r2 = options.r2Origin ? [options.r2Origin] : [];

  const directives: Array<[string, string[]]> = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'unsafe-inline'", ...(options.isDev ? ["'unsafe-eval'"] : []), ...plausible]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", ...media]],
    ["font-src", ["'self'"]],
    // Signed audio addresses come from the private storage bucket (FR-PLAY).
    ["media-src", ["'self'", "blob:", "https://*.r2.cloudflarestorage.com", ...media]],
    ["connect-src", ["'self'", ...plausible, ...supabase, ...r2, ...(options.isDev ? ["ws:", "wss:"] : [])]],
    // Click-to-load YouTube uses the privacy-enhanced host only (FR-SONG-07).
    ["frame-src", ["https://www.youtube-nocookie.com"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];

  const text = directives.map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!options.isDev) text.push("upgrade-insecure-requests");
  return text.join("; ");
}

/** Headers added to every response. HSTS only in production so local http keeps working. */
export function securityHeaders(options: CspOptions): HeaderPair[] {
  const headers: HeaderPair[] = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  if (options.noindex) headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
  if (!options.isDev) {
    headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" });
  }
  return headers;
}
