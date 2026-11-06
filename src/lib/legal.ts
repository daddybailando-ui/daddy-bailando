import type { LegalPage } from "./site-paths";

/** Section ids per legal page, in reading order. The text lives in `messages/*.json` under `legal`. */
export const LEGAL_SECTIONS: Record<LegalPage, readonly string[]> = {
  privacy: ["controller", "visiting", "listening", "buying", "forms", "processors", "retention", "rights"],
  terms: ["seller", "product", "order", "withdrawal", "liability", "law"],
  imprint: ["provider", "contact", "vat", "responsible", "dispute"],
  cookies: ["necessary", "statistics", "optional", "change"],
  "licensing-terms": ["personal", "singers", "broadcast", "video", "ai"],
};

/** The draft notice stays until the lawyer has signed the texts off and `LEGAL_REVIEWED=true` is set. */
export function legalIsReviewed(): boolean {
  return process.env.LEGAL_REVIEWED === "true";
}
