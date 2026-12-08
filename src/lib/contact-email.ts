/**
 * Public contact addresses show a lowercase domain (FR-CONT-06).
 * The local part is left as stored; only the part after @ is normalised.
 */
export function normalizeContactEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return trimmed;
  return `${trimmed.slice(0, at)}@${trimmed.slice(at + 1).toLowerCase()}`;
}
