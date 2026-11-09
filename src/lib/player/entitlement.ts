import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { auditLog, orderItems, orders, plans, subscriptions } from "@/lib/db/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PlayReason = "subscription" | "purchase" | "test" | "none";

export type PlayEntitlement = {
  allowed: boolean;
  reason: PlayReason;
};

/**
 * Emails that may hear full songs while paid subscriptions are not on sale.
 * Empty unless FULL_PLAY_TEST_ACCOUNTS is set. This does not create a subscription.
 */
export function fullPlayTestAccounts(raw = process.env.FULL_PLAY_TEST_ACCOUNTS ?? ""): ReadonlySet<string> {
  const emails = raw
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.includes("@") && !part.includes(" "));
  return new Set(emails);
}

/**
 * True only for an active subscription whose plan includes full play, or a paid order of this track.
 * A missing account, an ended subscription, or a refunded order is not enough. FR-PLAY-06, decision 71.
 */
export async function canPlayFull(
  db: Db,
  input: { accountId: string | null; email: string | null; trackId: string },
  testAccounts: ReadonlySet<string> = fullPlayTestAccounts(),
): Promise<PlayEntitlement> {
  const email = input.email?.trim().toLowerCase() ?? "";
  if (email && testAccounts.has(email)) return { allowed: true, reason: "test" };

  if (!input.accountId || !UUID.test(input.accountId) || !UUID.test(input.trackId)) {
    return { allowed: false, reason: "none" };
  }

  const [subscription] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(
      and(
        eq(subscriptions.accountId, input.accountId),
        eq(plans.fullPlay, true),
        inArray(subscriptions.status, ["active", "trialing"]),
        or(isNull(subscriptions.periodEnd), gt(subscriptions.periodEnd, sql`now()`)),
      ),
    )
    .limit(1);
  if (subscription) return { allowed: true, reason: "subscription" };

  const [purchase] = await db
    .select({ id: orderItems.id })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.accountId, input.accountId), eq(orders.status, "paid"), eq(orderItems.songId, input.trackId)))
    .limit(1);
  if (purchase) return { allowed: true, reason: "purchase" };

  return { allowed: false, reason: "none" };
}

/** Writes a full-song grant or a denial. The audio address is never stored. */
export async function logStreamDecision(
  db: Db,
  input: { actor: string; songId: string; granted: boolean; reason: PlayReason },
): Promise<void> {
  try {
    await db.insert(auditLog).values({
      actor: input.actor.slice(0, 200),
      action: input.granted ? "stream.full" : "stream.denied",
      target: input.songId,
      details: { reason: input.reason },
    });
  } catch {
    // A log failure must not stop playback.
  }
}
