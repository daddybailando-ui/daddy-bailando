import { asc } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { plans } from "@/lib/db/schema";
import { SAMPLE_PLANS, type PlanView } from "@/lib/plans-shared";

export const listPlans = cache(async (): Promise<PlanView[]> => {
  const db = getDb();
  if (!db) return [...SAMPLE_PLANS];
  const rows = await db.select().from(plans).orderBy(asc(plans.priceMonthCents));
  if (rows.length === 0) return [...SAMPLE_PLANS];
  return rows.map((row) => ({
    key: row.key,
    name: row.name,
    priceMonthCents: row.priceMonthCents,
    priceYearCents: row.priceYearCents,
    playlistLimit: row.playlistLimit,
    playlistSongLimit: row.playlistSongLimit,
    fullPlay: row.fullPlay,
    adFree: row.adFree,
    downloadDiscountPercent: row.downloadDiscountPercent,
    features: row.features,
  }));
});
