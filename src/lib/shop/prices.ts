export const SINGLE_PRICE_CENTS = 129;
export const ALBUM_PRICE_CENTS = 990;
export const PURCHASE_CURRENCY = "EUR";

export function allocatePrice(totalCents: number, itemCount: number): number[] {
  if (!Number.isInteger(totalCents) || totalCents < 0 || !Number.isInteger(itemCount) || itemCount < 1) {
    throw new Error("Cannot allocate price across an empty or invalid item list");
  }
  const base = Math.floor(totalCents / itemCount);
  const remainder = totalCents % itemCount;
  return Array.from({ length: itemCount }, (_, index) => base + (index < remainder ? 1 : 0));
}
