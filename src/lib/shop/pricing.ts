export type Totals = {
  /** Price without VAT. */
  netCents: number;
  vatCents: number;
  /** What the buyer pays. */
  totalCents: number;
};

/**
 * Price and VAT for one order (FR-SHOP-02, FR-SHOP-12). The price comes from the database. When
 * prices include VAT the buyer pays the price and the VAT line is the share inside it; otherwise
 * VAT is added on top. The rate is a setting that Carl's tax adviser confirms.
 */
export function computeTotals(priceCents: number, ratePercent: number, includesVat: boolean): Totals {
  const rate = ratePercent / 100;
  if (includesVat) {
    const vatCents = Math.round(priceCents - priceCents / (1 + rate));
    return { netCents: priceCents - vatCents, vatCents, totalCents: priceCents };
  }
  const vatCents = Math.round(priceCents * rate);
  return { netCents: priceCents, vatCents, totalCents: priceCents + vatCents };
}

/** Order number shown on the receipt: date plus the first characters of the id. Unique and easy to quote. */
export function orderNumber(id: string, createdAt: Date): string {
  const day = createdAt.toISOString().slice(0, 10).replaceAll("-", "");
  return `DB-${day}-${id.replaceAll("-", "").slice(0, 6).toUpperCase()}`;
}
