/**
 * Plan types and pure helpers. Safe to import from client components: no database code here
 * (the database lives in `lib/data/plans.ts`, which is server only).
 */
export type PlanView = {
  key: string;
  name: string;
  priceMonthCents: number;
  priceYearCents: number;
  playlistLimit: number | null;
  playlistSongLimit: number | null;
  fullPlay: boolean;
  adFree: boolean;
  downloadDiscountPercent: number;
  /** Feature keys translated on the page (FR-SUB-04). */
  features: string[];
};

/**
 * Sample plans used until Carl sets prices in admin (FR-SUB-04, PRD section 20). Yearly prices
 * are twelve months minus a small saving so the switch can show a calculated figure.
 */
export const SAMPLE_PLANS: ReadonlyArray<PlanView> = [
  {
    key: "free",
    name: "Free listener",
    priceMonthCents: 0,
    priceYearCents: 0,
    playlistLimit: 3,
    playlistSongLimit: 50,
    fullPlay: false,
    adFree: false,
    downloadDiscountPercent: 0,
    features: ["previews", "purchases", "licences", "playlists"],
  },
  {
    key: "all-access",
    name: "All-access",
    priceMonthCents: 499,
    priceYearCents: 4990,
    playlistLimit: null,
    playlistSongLimit: null,
    fullPlay: true,
    adFree: true,
    downloadDiscountPercent: 20,
    features: ["streaming", "unlimitedPlaylists", "earlyAccess", "discounts", "noAds"],
  },
];

/** Yearly saving in cents from the two prices (FR-SUB-02). Never typed in by hand. */
export function yearlySavingCents(plan: Pick<PlanView, "priceMonthCents" | "priceYearCents">): number {
  return Math.max(0, plan.priceMonthCents * 12 - plan.priceYearCents);
}
