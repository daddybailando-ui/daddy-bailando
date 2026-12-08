/**
 * Path redirects from the previous daddybailando.com site so old links keep working (PRD section 15).
 * The list of old addresses has not been supplied yet (open question in docs/decisions.md); add
 * one `{ from, to }` pair per old address. Host aliases (apex and the Vercel production URL) live in
 * `site-url.ts`. Plain strings only: next.config.ts loads this file.
 */
export type LegacyRedirect = { from: string; to: string };

export const LEGACY_REDIRECTS: ReadonlyArray<LegacyRedirect> = [];
