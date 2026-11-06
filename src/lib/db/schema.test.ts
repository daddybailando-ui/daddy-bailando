import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "./client";
import { queryRows } from "./query";
import { orders, songs } from "./schema";
import { createTestDb } from "./test-db";

describe("database schema and migrations", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);

  it("enables row level security on every public table", async () => {
    const rows = await queryRows(
      db,
      sql`select tablename from pg_tables where schemaname = 'public' and rowsecurity = false and tablename not like '%drizzle%'`,
    );
    expect(rows).toHaveLength(0);
  });

  it("rejects a second order for the same provider capture (idempotent webhooks)", async () => {
    const base = {
      email: "a@example.com",
      provider: "stripe" as const,
      amountCents: 149,
      providerCaptureId: "cap_1",
    };
    await db.insert(orders).values({ ...base, tokenHash: "h1", providerOrderId: "o1" });
    await expect(
      db.insert(orders).values({ ...base, tokenHash: "h2", providerOrderId: "o2" }),
    ).rejects.toThrow();
    // Same capture id on the other provider is allowed (Decision 5).
    await db
      .insert(orders)
      .values({ ...base, provider: "paypal", tokenHash: "h3", providerOrderId: "o3" });
  });

  it("searches title, style and lyrics, and tolerates typos", async () => {
    await db.insert(songs).values([
      {
        slug: "hulu-pulu",
        catalogueId: "DB-001",
        title: "Hulu Pulu",
        style: "Tropical Pop",
        lyrics: "smile and dance under the sunshine",
        status: "published",
      },
      { slug: "mama-mambo", catalogueId: "DB-002", title: "Mama Loves Mambo", style: "Latin" },
    ]);

    const byLyrics = await queryRows(
      db,
      sql`select title from songs where search_vector @@ plainto_tsquery('simple', 'sunshine')`,
    );
    expect(byLyrics).toHaveLength(1);

    const typo = await queryRows<{ title: string }>(
      db,
      sql`select title from songs where title % 'Hullu Pulu' order by similarity(title, 'Hullu Pulu') desc`,
    );
    expect(typo[0]).toMatchObject({ title: "Hulu Pulu" });
  });
});
