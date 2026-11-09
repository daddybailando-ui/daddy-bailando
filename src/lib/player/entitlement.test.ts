import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { accounts, auditLog, orderItems, orders, plans, songs, subscriptions } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { canPlayFull, fullPlayTestAccounts, logStreamDecision } from "./entitlement";

describe("canPlayFull (FR-PLAY-06)", () => {
  let db: Db;
  let trackId: string;
  let otherTrackId: string;
  let accountId: string;
  let allAccessId: string;
  let freeId: string;

  beforeAll(async () => {
    db = await createTestDb();
    const base = { style: "Reggae", lengthSeconds: 200, rightsHolder: "Daddy Bailando", status: "published" as const };
    const [track] = await db
      .insert(songs)
      .values({ ...base, slug: "bought", catalogueId: "DB-901", title: "Bought", streamKey: "songs/a/stream.m4a", previewKey: "songs/a/preview.m4a" })
      .returning({ id: songs.id });
    const [other] = await db
      .insert(songs)
      .values({ ...base, slug: "other", catalogueId: "DB-902", title: "Other", streamKey: "songs/b/stream.m4a", previewKey: "songs/b/preview.m4a" })
      .returning({ id: songs.id });
    const [account] = await db
      .insert(accounts)
      .values({ email: "listener@example.com", authUserId: "00000000-0000-4000-8000-000000000010" })
      .returning({ id: accounts.id });
    const [allAccess] = await db
      .insert(plans)
      .values({ key: "all_access", name: "All-access", fullPlay: true })
      .returning({ id: plans.id });
    const [free] = await db.insert(plans).values({ key: "free", name: "Free", fullPlay: false }).returning({ id: plans.id });
    trackId = track?.id ?? "";
    otherTrackId = other?.id ?? "";
    accountId = account?.id ?? "";
    allAccessId = allAccess?.id ?? "";
    freeId = free?.id ?? "";
  }, 60_000);

  const ask = (extra: Partial<{ accountId: string | null; email: string | null; trackId: string }> = {}, allow = new Set<string>()) =>
    canPlayFull(db, { accountId, email: "listener@example.com", trackId, ...extra }, allow);

  it("reads the test-account list and ignores blanks", () => {
    expect(fullPlayTestAccounts("  Owner@Example.com, ,not-an-email ,, second@example.com ")).toEqual(
      new Set(["owner@example.com", "second@example.com"]),
    );
    expect(fullPlayTestAccounts("")).toEqual(new Set());
  });

  it("denies a guest and a signed-in listener with no subscription and no purchase", async () => {
    expect(await canPlayFull(db, { accountId: null, email: null, trackId }, new Set())).toEqual({
      allowed: false,
      reason: "none",
    });
    expect(await ask()).toEqual({ allowed: false, reason: "none" });
  });

  it("allows a named test account without creating a subscription", async () => {
    expect(await ask({ accountId: null, email: "Owner@Example.com" }, new Set(["owner@example.com"]))).toEqual({
      allowed: true,
      reason: "test",
    });
  });

  it("allows an active full-play subscription and refuses a free or ended one", async () => {
    const [freeSub] = await db
      .insert(subscriptions)
      .values({ accountId, planId: freeId, providerSubscriptionId: "sub_free", status: "active" })
      .returning({ id: subscriptions.id });
    expect(await ask()).toEqual({ allowed: false, reason: "none" });
    await db.delete(subscriptions).where(eq(subscriptions.id, freeSub?.id ?? ""));

    await db.insert(subscriptions).values({
      accountId,
      planId: allAccessId,
      providerSubscriptionId: "sub_old",
      status: "active",
      periodEnd: new Date(Date.now() - 60_000),
    });
    expect(await ask()).toEqual({ allowed: false, reason: "none" });

    await db.insert(subscriptions).values({
      accountId,
      planId: allAccessId,
      providerSubscriptionId: "sub_live",
      status: "active",
      periodEnd: new Date(Date.now() + 86_400_000),
    });
    expect(await ask()).toEqual({ allowed: true, reason: "subscription" });
    await db.delete(subscriptions).where(eq(subscriptions.accountId, accountId));
  });

  it("allows a paid order for that track only", async () => {
    const [paid] = await db
      .insert(orders)
      .values({
        tokenHash: "hash-paid",
        email: "listener@example.com",
        status: "paid",
        provider: "stripe",
        providerOrderId: "order-paid",
        amountCents: 149,
        accountId,
      })
      .returning({ id: orders.id });
    await db.insert(orderItems).values({ orderId: paid?.id ?? "", songId: trackId, format: "mp3", priceCents: 149 });
    expect(await ask()).toEqual({ allowed: true, reason: "purchase" });
    expect(await ask({ trackId: otherTrackId })).toEqual({ allowed: false, reason: "none" });

    const [refunded] = await db
      .insert(orders)
      .values({
        tokenHash: "hash-refunded",
        email: "listener@example.com",
        status: "refunded",
        provider: "stripe",
        providerOrderId: "order-refunded",
        amountCents: 149,
        accountId,
      })
      .returning({ id: orders.id });
    await db.insert(orderItems).values({ orderId: refunded?.id ?? "", songId: otherTrackId, format: "mp3", priceCents: 149 });
    expect(await ask({ trackId: otherTrackId })).toEqual({ allowed: false, reason: "none" });
  });

  it("logs a grant and a denial without the audio address", async () => {
    await logStreamDecision(db, { actor: accountId, songId: trackId, granted: true, reason: "purchase" });
    await logStreamDecision(db, { actor: "guest", songId: trackId, granted: false, reason: "none" });
    const rows = await db.select().from(auditLog);
    expect(rows.map((row) => row.action).sort()).toEqual(["stream.denied", "stream.full"]);
    expect(JSON.stringify(rows)).not.toContain("stream.m4a");
    expect(JSON.stringify(rows)).not.toContain("http");
  });
});
