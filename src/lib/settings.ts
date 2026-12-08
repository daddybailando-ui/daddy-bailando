import { cache } from "react";
import { normalizeContactEmail } from "@/lib/contact-email";
import { PREVIEW_SECONDS } from "@/lib/player/preview-limit";
import { resolveSiteUrl } from "./site-url";
import type { SocialKey } from "./social";
import type { Partner } from "./types";

export type { SocialKey } from "./social";

/** Default preview length in seconds (PRD section 20). The audio worker cuts previews to the saved setting. */
export { PREVIEW_SECONDS };

export type SellerDetails = { name: string; address: string | null; vatId: string | null };

export type SiteSettings = {
  siteUrl: string;
  contactEmail: string | null;
  tagline: string;
  /** Real profile links; only platforms with a link are shown (FR-FOOT-05). */
  social: Partial<Record<SocialKey, string>>;
  supportUrl: string | null;
  /** Guests hear 30 second previews by default (PRD section 20). */
  guestFullPlay: boolean;
  /** Kept for older settings rows. Playback ignores it: full songs need canPlayFull (decision 71). */
  memberFullPlay: boolean;
  /** Legacy setting retained for stored rows; checkout always requires a signed-in listener. */
  requireSignInToBuy: boolean;
  previewSeconds: number;
  adsEnabled: boolean;
  cdOrdersOpen: boolean;
  downloadExpiryDays: number;
  downloadLimit: number;
  pricesIncludeVat: boolean;
  /** VAT rate in percent used for the VAT line on receipts; Carl's tax adviser confirms it (FR-SHOP-12). */
  vatRatePercent: number;
  /** Seller details printed on receipts (FR-SHOP-12). Empty fields are left out until Carl supplies them. */
  seller: SellerDetails;
  /** Singers section items Carl has switched on (FR-IND-02). */
  singerOfferings: string[];
  partners: Partner[];
};

/** Real links found in PRD section 22. Others stay empty until Carl supplies them. */
export const DEFAULT_SETTINGS: SiteSettings = {
  siteUrl: process.env.SITE_URL ?? "http://localhost:3000",
  contactEmail: normalizeContactEmail(process.env.MAIL_TO_CARL),
  tagline: "Music changes its tools, not its soul",
  social: {
    spotify: "https://open.spotify.com/artist/1eqGGrKavqH6XfuRDyZliW",
    appleMusic: "https://music.apple.com/us/artist/daddy-bailando/1873829345",
    youtube: "https://www.youtube.com/@DaddyBailando/",
    instagram: "https://www.instagram.com/daddy_bailando/",
  },
  supportUrl: null,
  guestFullPlay: false,
  memberFullPlay: true,
  requireSignInToBuy: true,
  previewSeconds: PREVIEW_SECONDS,
  adsEnabled: false,
  cdOrdersOpen: false,
  downloadExpiryDays: 7,
  downloadLimit: 5,
  pricesIncludeVat: true,
  vatRatePercent: 19,
  seller: { name: "Daddy Bailando", address: null, vatId: null },
  singerOfferings: ["backingTracks", "demos", "instrumentals", "customVersions", "performanceLicences"],
  partners: [],
};

/**
 * Settings are read once per request. Overrides from the `settings` table are merged in
 * by the data layer (see lib/db/settings-store.ts).
 */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const { loadSettingsOverrides } = await import("./db/settings-store");
  const overrides = await loadSettingsOverrides();
  const merged = {
    ...DEFAULT_SETTINGS,
    ...overrides,
    requireSignInToBuy: true,
    social: { ...DEFAULT_SETTINGS.social, ...(overrides.social ?? {}) },
  };
  return { ...merged, contactEmail: normalizeContactEmail(merged.contactEmail) };
});
