import { asc } from "drizzle-orm";
import { z } from "zod";
import type { SiteSettings } from "../settings";
import { getDb, type Db } from "./client";
import { partners, settings } from "./schema";

const settingsSchema = z
  .object({
    contact_email: z.string().email().nullable(),
    tagline: z.string(),
    social: z.record(z.string(), z.string().url().or(z.literal(""))),
    support_url: z.string().url().nullable(),
    guest_full_play: z.boolean(),
    member_full_play: z.boolean(),
    require_sign_in_to_buy: z.boolean(),
    preview_seconds: z.number().int().min(5).max(120),
    ads_enabled: z.boolean(),
    cd_orders_open: z.boolean(),
    download_expiry_days: z.number().int().min(1).max(365),
    download_limit: z.number().int().min(1).max(100),
    prices_include_vat: z.boolean(),
    vat_rate_percent: z.number().min(0).max(30),
    seller: z.object({
      name: z.string().min(1).max(200),
      address: z.string().max(500).nullable(),
      vat_id: z.string().max(50).nullable(),
    }),
    singer_offerings: z.array(z.string()),
  })
  .partial();

export type SettingsKey = keyof z.infer<typeof settingsSchema>;

export const SETTINGS_KEYS = Object.keys(settingsSchema.shape) as SettingsKey[];

/** Maps `settings` table rows onto SiteSettings. Invalid or missing rows fall back to defaults. */
export function mapSettings(rows: Array<{ key: string; value: unknown }>): Partial<SiteSettings> {
  const raw: Record<string, unknown> = {};
  for (const row of rows) raw[row.key] = row.value;
  const parsed = settingsSchema.safeParse(raw);
  const data = parsed.success ? parsed.data : {};
  const out: Partial<SiteSettings> = {};
  if (data.contact_email !== undefined) out.contactEmail = data.contact_email;
  if (data.tagline !== undefined) out.tagline = data.tagline;
  if (data.social !== undefined) {
    const social: SiteSettings["social"] = {};
    for (const [key, value] of Object.entries(data.social)) {
      if (value) social[key as keyof SiteSettings["social"]] = value;
    }
    out.social = social;
  }
  if (data.support_url !== undefined) out.supportUrl = data.support_url;
  if (data.guest_full_play !== undefined) out.guestFullPlay = data.guest_full_play;
  if (data.member_full_play !== undefined) out.memberFullPlay = data.member_full_play;
  if (data.require_sign_in_to_buy !== undefined) out.requireSignInToBuy = data.require_sign_in_to_buy;
  if (data.preview_seconds !== undefined) out.previewSeconds = data.preview_seconds;
  if (data.ads_enabled !== undefined) out.adsEnabled = data.ads_enabled;
  if (data.cd_orders_open !== undefined) out.cdOrdersOpen = data.cd_orders_open;
  if (data.download_expiry_days !== undefined) out.downloadExpiryDays = data.download_expiry_days;
  if (data.download_limit !== undefined) out.downloadLimit = data.download_limit;
  if (data.prices_include_vat !== undefined) out.pricesIncludeVat = data.prices_include_vat;
  if (data.vat_rate_percent !== undefined) out.vatRatePercent = data.vat_rate_percent;
  if (data.seller !== undefined) {
    out.seller = { name: data.seller.name, address: data.seller.address, vatId: data.seller.vat_id };
  }
  if (data.singer_offerings !== undefined) out.singerOfferings = data.singer_offerings;
  return out;
}

export async function loadSettingsFrom(db: Db): Promise<Partial<SiteSettings>> {
  const [rows, partnerRows] = await Promise.all([
    db.select({ key: settings.key, value: settings.value }).from(settings),
    db.select().from(partners).orderBy(asc(partners.position), asc(partners.name)),
  ]);
  const out = mapSettings(rows);
  if (partnerRows.length > 0) {
    out.partners = partnerRows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      description: row.description,
      url: row.url,
      logoKey: row.logoKey,
    }));
  }
  return out;
}

/** Overrides stored in the `settings` and `partners` tables. Empty without a database (sample mode). */
export async function loadSettingsOverrides(): Promise<Partial<SiteSettings>> {
  const db = getDb();
  if (!db) return {};
  try {
    return await loadSettingsFrom(db);
  } catch (error) {
    console.error("[settings] could not load overrides, using defaults", error);
    return {};
  }
}
