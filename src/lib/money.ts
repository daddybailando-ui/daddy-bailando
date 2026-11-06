/** Money is stored in cents with a currency code (PRD section 10). Prices are euros in every language (FR-SHOP-16). */
export function formatMoney(cents: number, locale = "en", currency = "EUR"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}

/** Yearly saving as a rounded percent, calculated from the plan prices (FR-SUB-02). */
export function yearlySavingPercent(monthCents: number, yearCents: number): number {
  if (monthCents <= 0) return 0;
  const full = monthCents * 12;
  if (yearCents >= full) return 0;
  return Math.round(((full - yearCents) / full) * 100);
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
