/**
 * The page to return to after sign-in. Only same-site relative paths are accepted, never an
 * address with a host, so the sign-in flow cannot be used as an open redirect.
 */
export function safeNextPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || raw.length > 500) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  // Control characters and encoded slashes at the start can be turned into protocol-relative links.
  if (/[\u0000-\u001f]/.test(raw) || /^\/%2f/i.test(raw) || /^\/%5c/i.test(raw)) return fallback;
  return raw;
}

/** The sign-in address that brings the visitor back to `returnTo` (a path with an optional query). */
export function signInPath(returnTo: string, localePrefix = ""): string {
  return `${localePrefix}/signin?next=${encodeURIComponent(safeNextPath(returnTo))}`;
}
