import { and, eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { pages } from "@/lib/db/schema";

/** Editable page body from admin (FR-ABOUT-02). Falls back to null so the page uses translations. */
export const getPageText = cache(async (key: string, locale: string): Promise<string | null> => {
  const db = getDb();
  if (!db) return null;
  const [row] = await db
    .select({ body: pages.body })
    .from(pages)
    .where(and(eq(pages.key, key), eq(pages.locale, locale)))
    .limit(1);
  if (row?.body) return row.body;
  if (locale === "en") return null;
  const [fallback] = await db
    .select({ body: pages.body })
    .from(pages)
    .where(and(eq(pages.key, key), eq(pages.locale, "en")))
    .limit(1);
  return fallback?.body ?? null;
});
