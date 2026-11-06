/**
 * Redirects from addresses on the current daddybailando.com so no link breaks (PRD section 15).
 * The list of old addresses has not been supplied yet (open question in docs/decisions.md); add
 * one `{ from, to }` pair per old address. Plain strings only: next.config.ts loads this file.
 */
export type LegacyRedirect = { from: string; to: string };

export const LEGACY_REDIRECTS: ReadonlyArray<LegacyRedirect> = [];
