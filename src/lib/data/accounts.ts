import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { accounts, orders } from "@/lib/db/schema";

export type AccountRole = "listener" | "admin" | "station";

export type AuthIdentity = {
  /** Supabase auth.users id. */
  authUserId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
};

export type AccountRow = typeof accounts.$inferSelect;

/**
 * Creates the account on first sign-in and keeps name, email and picture current afterwards
 * (FR-ACC-01: only those three are stored, never a password). Orders bought as a guest with the
 * same email are linked to the account (FR-ACC-07).
 */
export async function upsertAccount(db: Db, identity: AuthIdentity, locale: string): Promise<AccountRow> {
  const email = identity.email.trim().toLowerCase();
  const [existing] = await db.select().from(accounts).where(eq(accounts.authUserId, identity.authUserId)).limit(1);

  let account: AccountRow | undefined;
  if (existing) {
    [account] = await db
      .update(accounts)
      .set({ email, name: identity.name, avatarUrl: identity.avatarUrl })
      .where(eq(accounts.id, existing.id))
      .returning();
  } else {
    // A station account may already exist for this address (created by admin before first sign-in).
    const [byEmail] = await db
      .select()
      .from(accounts)
      .where(and(eq(sql`lower(${accounts.email})`, email), isNull(accounts.authUserId)))
      .limit(1);
    if (byEmail) {
      [account] = await db
        .update(accounts)
        .set({ authUserId: identity.authUserId, name: identity.name, avatarUrl: identity.avatarUrl })
        .where(eq(accounts.id, byEmail.id))
        .returning();
    } else {
      [account] = await db
        .insert(accounts)
        .values({ authUserId: identity.authUserId, email, name: identity.name, avatarUrl: identity.avatarUrl, locale })
        .returning();
    }
  }
  if (!account) throw new Error("Could not save the account");

  await linkGuestOrders(db, account.id, email);
  return account;
}

/** Links orders placed as a guest with this email to the account. Returns how many were linked. */
export async function linkGuestOrders(db: Db, accountId: string, email: string): Promise<number> {
  const linked = await db
    .update(orders)
    .set({ accountId })
    .where(and(isNull(orders.accountId), eq(sql`lower(${orders.email})`, email.trim().toLowerCase())))
    .returning({ id: orders.id });
  return linked.length;
}

export async function getAccountByAuthId(db: Db, authUserId: string): Promise<AccountRow | null> {
  const [row] = await db.select().from(accounts).where(eq(accounts.authUserId, authUserId)).limit(1);
  return row ?? null;
}

/**
 * Deletes the account and everything that hangs off it (playlists go with it). Orders stay for the
 * accounting period the law requires, but lose their link to the account (FR-ACC-08); the privacy
 * policy says so. Returns false when the account does not exist.
 */
export async function deleteAccount(db: Db, accountId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.update(orders).set({ accountId: null }).where(eq(orders.accountId, accountId));
    const removed = await tx.delete(accounts).where(eq(accounts.id, accountId)).returning({ id: accounts.id });
    return removed.length > 0;
  });
}
