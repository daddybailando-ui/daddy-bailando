/** First year the portal was published. The footer never starts earlier than this. */
export const COPYRIGHT_START_YEAR = 2026;

/**
 * Year text for the footer (FR-FOOT, decision 82). Until 2026 it is that year alone;
 * from 2027 it is a range that grows on 1 January from the server clock.
 */
export function copyrightYearText(now: Date = new Date()): string {
  const year = now.getFullYear();
  if (year > COPYRIGHT_START_YEAR) return `${COPYRIGHT_START_YEAR}-${year}`;
  return String(COPYRIGHT_START_YEAR);
}
