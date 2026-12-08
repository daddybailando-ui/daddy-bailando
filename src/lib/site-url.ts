/**
 * Public production origin (PRD launch, FR-SONG-06, decision 77). next.config.ts loads this
 * file, so it stays free of app imports.
 */
export const PUBLIC_SITE_URL = "https://www.daddybailando.com";
export const PUBLIC_SITE_HOST = "www.daddybailando.com";
export const LOCAL_SITE_URL = "http://localhost:3000";

/** Hosts that serve the same production site and must canonicalise to the public www origin. */
export const PRODUCTION_ALIAS_HOSTS = ["daddybailando.com", "daddy-bailando.vercel.app"] as const;

export type HostRedirect = {
  source: string;
  destination: string;
  permanent: true;
  has: Array<{ type: "host"; value: string }>;
};

function isProductionAlias(hostname: string): boolean {
  return hostname === PUBLIC_SITE_HOST || (PRODUCTION_ALIAS_HOSTS as readonly string[]).includes(hostname);
}

/**
 * Canonical public URL for this environment. Production aliases (apex and the Vercel
 * production host) become https://www.daddybailando.com. Preview deployments and localhost stay as they are.
 */
export function resolveSiteUrl(raw: string | undefined): string {
  const value = (raw?.trim() || LOCAL_SITE_URL).replace(/\/$/, "");
  try {
    const url = new URL(value);
    if (isProductionAlias(url.hostname)) return PUBLIC_SITE_URL;
    return value;
  } catch {
    return LOCAL_SITE_URL;
  }
}

/** Origin used in auth emails, short links and checkout returns: never the browser. */
export function publicOrigin(request: Request): string {
  return resolveSiteUrl(new URL(request.url).origin);
}

export const PUBLIC_HOST_REDIRECTS: ReadonlyArray<HostRedirect> = PRODUCTION_ALIAS_HOSTS.flatMap((host) => [
  {
    source: "/",
    has: [{ type: "host", value: host }],
    destination: PUBLIC_SITE_URL,
    permanent: true,
  },
  {
    source: "/:path*",
    has: [{ type: "host", value: host }],
    destination: `${PUBLIC_SITE_URL}/:path*`,
    permanent: true,
  },
]);
