import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { accounts, orders, playlists } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { eq } from "drizzle-orm";
import { deleteAccount, getAccountByAuthId, upsertAccount } from "./accounts";
import { listOrdersForAccount } from "./orders";

const AUTH_ID = "11111111-1111-4111-8111-111111111111";

describe("listener accounts (FR-ACC-01, 02, 07, 08)", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
    await db.insert(orders).values([
      { tokenHash: "t1", email: "Fan@Example.com", status: "paid", provider: "stripe", providerOrderId: "pi_1", amountCents: 499 },
      { tokenHash: "t2", email: "other@example.com", status: "paid", provider: "stripe", providerOrderId: "pi_2", amountCents: 499 },
      { tokenHash: "t3", email: "fan@example.com", status: "created", provider: "stripe", providerOrderId: "pi_3", amountCents: 499 },
    ]);
  }, 60_000);

  it("creates the account on first sign-in and links guest orders by email", async () => {
    const account = await upsertAccount(db, { authUserId: AUTH_ID, email: " Fan@Example.com ", name: "Fan", avatarUrl: null }, "de");
    expect(account.email).toBe("fan@example.com");
    expect(account.role).toBe("listener");
    expect(account.locale).toBe("de");

    const linked = await db.select().from(orders).where(eq(orders.accountId, account.id));
    expect(linked.map((o) => o.providerOrderId).sort()).toEqual(["pi_1", "pi_3"]);
  });

  it("keeps one account per sign-in and refreshes name and picture", async () => {
    const again = await upsertAccount(db, { authUserId: AUTH_ID, email: "fan@example.com", name: "Fan Two", avatarUrl: "https://example.com/a.png" }, "en");
    expect(again.name).toBe("Fan Two");
    expect(again.locale).toBe("de");
    expect(await db.select().from(accounts)).toHaveLength(1);
    expect((await getAccountByAuthId(db, AUTH_ID))?.id).toBe(again.id);
    expect(await getAccountByAuthId(db, "22222222-2222-4222-8222-222222222222")).toBeNull();
  });

  it("lists only paid orders of the account", async () => {
    const account = await getAccountByAuthId(db, AUTH_ID);
    const list = await listOrdersForAccount(db, account?.id ?? "");
    expect(list.map((o) => o.providerOrderId)).toEqual(["pi_1"]);
  });

  it("claims a station account that exists without a sign-in yet", async () => {
    await db.insert(accounts).values({ email: "radio@example.com", role: "station" });
    const claimed = await upsertAccount(db, { authUserId: "33333333-3333-4333-8333-333333333333", email: "Radio@example.com", name: null, avatarUrl: null }, "en");
    expect(claimed.role).toBe("station");
  });

  it("deletes the account and its playlists but keeps the orders", async () => {
    const account = await getAccountByAuthId(db, AUTH_ID);
    const id = account?.id ?? "";
    await db.insert(playlists).values({ accountId: id, title: "Mine", position: 0 });

    expect(await deleteAccount(db, id)).toBe(true);
    expect(await getAccountByAuthId(db, AUTH_ID)).toBeNull();
    expect(await db.select().from(playlists).where(eq(playlists.accountId, id))).toHaveLength(0);
    const kept = await db.select().from(orders).where(eq(orders.email, "Fan@Example.com"));
    expect(kept).toHaveLength(1);
    expect(kept[0]?.accountId).toBeNull();
    expect(await deleteAccount(db, id)).toBe(false);
  });
});
