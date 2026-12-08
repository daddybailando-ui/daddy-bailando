import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, ilike, inArray, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { downloadTokens, orderItems, orders, songs, webhookEvents } from "@/lib/db/schema";
import type { PaymentEvent, ProviderName } from "@/lib/payments/types";
import { downloadKey } from "@/lib/shop/album-formats";
import { orderNumber } from "@/lib/shop/pricing";
import { deriveToken, hashToken } from "@/lib/shop/tokens";

export type DeliverySettings = { expiryDays: number; limit: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/* ------------------------------------------------------------------ creating an order */

export type PendingOrderInput = {
  provider: ProviderName;
  email: string;
  locale: string;
  accountId: string | null;
  albumSlug?: string | null;
  albumTitle?: string | null;
  items: ReadonlyArray<{ songId: string; format: string; priceCents: number }>;
  /** What the buyer pays (cents), already decided on the server. */
  amountCents: number;
  vatCents: number;
};

/**
 * Saves the order as "created" before the buyer is sent to the payment page. It becomes "paid"
 * only from a verified payment event or a confirmed capture (FR-SHOP-05, FR-SHOP-07).
 */
export async function createPendingOrder(db: Db, input: PendingOrderInput): Promise<{ orderId: string; orderToken: string }> {
  const orderId = randomUUID();
  const orderToken = deriveToken("order", orderId);
  await db.transaction(async (tx) => {
    await tx.insert(orders).values({
      id: orderId,
      tokenHash: hashToken(orderToken),
      email: input.email.trim().toLowerCase(),
      status: "created",
      provider: input.provider,
      // Replaced by the provider's id as soon as the provider has created the order.
      providerOrderId: `pending-${orderId}`,
      amountCents: input.amountCents,
      currency: "EUR",
      vatCents: input.vatCents,
      albumSlug: input.albumSlug ?? null,
      albumTitle: input.albumTitle ?? null,
      locale: input.locale,
      accountId: input.accountId,
    });
    await tx.insert(orderItems).values(
      input.items.map((item) => ({
        orderId,
        songId: item.songId,
        format: item.format,
        priceCents: item.priceCents,
      })),
    );
  });
  return { orderId, orderToken };
}

export async function attachProviderOrder(db: Db, orderId: string, providerOrderId: string): Promise<void> {
  await db.update(orders).set({ providerOrderId }).where(eq(orders.id, orderId));
}

/** Removes an order that never reached the payment page (the provider refused to create it). */
export async function discardPendingOrder(db: Db, orderId: string): Promise<void> {
  await db.delete(orders).where(and(eq(orders.id, orderId), eq(orders.status, "created")));
}

/* ------------------------------------------------------------------ download links */

type Executor = Pick<Db, "select" | "insert" | "update">;

/**
 * Gives every item of the order a fresh personal link and cancels the earlier ones
 * (FR-SHOP-09, FR-SHOP-10, FR-SHOP-11). Tokens come from the row id, so they are never stored.
 */
export async function issueDownloadLinks(db: Executor, orderId: string, delivery: DeliverySettings): Promise<void> {
  await db
    .update(downloadTokens)
    .set({ revoked: true })
    .where(and(eq(downloadTokens.orderId, orderId), eq(downloadTokens.revoked, false)));
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  if (items.length === 0) return;
  const expiresAt = new Date(Date.now() + delivery.expiryDays * 86_400_000);
  await db.insert(downloadTokens).values(
    items.map((item) => {
      const id = randomUUID();
      return {
        id,
        orderId,
        songId: item.songId,
        format: item.format,
        tokenHash: hashToken(deriveToken("download", id)),
        expiresAt,
        downloadsLeft: delivery.limit,
      };
    }),
  );
}

/* ------------------------------------------------------------------ payment results */

export type SettleResult =
  | { outcome: "paid"; orderId: string }
  | { outcome: "already_paid"; orderId: string }
  | { outcome: "ignored"; orderId: string }
  | { outcome: "amount_mismatch"; orderId: string }
  | { outcome: "not_found" };

type OrderLookup = { provider: ProviderName; providerOrderId?: string | null; orderRef?: string | null; captureId?: string | null };

async function findOrder(db: Executor, lookup: OrderLookup) {
  if (lookup.orderRef && isUuid(lookup.orderRef)) {
    const [row] = await db.select().from(orders).where(and(eq(orders.id, lookup.orderRef), eq(orders.provider, lookup.provider))).limit(1);
    if (row) return row;
  }
  if (lookup.providerOrderId) {
    const [row] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.provider, lookup.provider), eq(orders.providerOrderId, lookup.providerOrderId)))
      .limit(1);
    if (row) return row;
  }
  if (lookup.captureId) {
    const [row] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.provider, lookup.provider), eq(orders.providerCaptureId, lookup.captureId)))
      .limit(1);
    if (row) return row;
  }
  return null;
}

/**
 * Marks the order paid and creates the download links, exactly once (FR-SHOP-05, FR-SHOP-06).
 * Safe to call again for the same payment: the second call finds the order already paid.
 */
export async function settleOrderPaid(
  db: Db,
  lookup: OrderLookup & { captureId: string; amountCents: number | null },
  delivery: DeliverySettings,
): Promise<SettleResult> {
  return db.transaction(async (tx) => {
    const order = await findOrder(tx, lookup);
    if (!order) return { outcome: "not_found" } as const;
    if (order.status === "paid") return { outcome: "already_paid", orderId: order.id } as const;
    if (order.status !== "created") return { outcome: "ignored", orderId: order.id } as const;
    // The provider created the payment with our price; anything else is a mismatch to look at by hand.
    if (lookup.amountCents !== null && lookup.amountCents !== order.amountCents) {
      return { outcome: "amount_mismatch", orderId: order.id } as const;
    }
    const won = await tx
      .update(orders)
      .set({ status: "paid", providerCaptureId: lookup.captureId })
      .where(and(eq(orders.id, order.id), eq(orders.status, "created")))
      .returning({ id: orders.id });
    if (won.length === 0) return { outcome: "already_paid", orderId: order.id } as const;
    await issueDownloadLinks(tx, order.id, delivery);
    return { outcome: "paid", orderId: order.id } as const;
  });
}

/** A failed or expired payment: only an order still waiting for payment changes (FR-SHOP-07, FR-SHOP-17). */
export async function settleOrderFailed(db: Db, lookup: OrderLookup): Promise<string | null> {
  const order = await findOrder(db, lookup);
  if (!order) return null;
  await db.update(orders).set({ status: "failed" }).where(and(eq(orders.id, order.id), eq(orders.status, "created")));
  return order.id;
}

/** Refund or dispute: the status changes and every link stops working at once (FR-SHOP-07). */
export async function settleOrderReversed(
  db: Db,
  lookup: OrderLookup,
  status: "refunded" | "disputed",
): Promise<string | null> {
  return db.transaction(async (tx) => {
    const order = await findOrder(tx, lookup);
    if (!order) return null;
    // A refund is final; a dispute on a refunded order changes nothing.
    if (order.status === "refunded" || (order.status === "disputed" && status === "disputed")) return order.id;
    if (order.status === "paid" || order.status === "disputed") {
      await tx.update(orders).set({ status }).where(eq(orders.id, order.id));
    }
    await tx.update(downloadTokens).set({ revoked: true }).where(eq(downloadTokens.orderId, order.id));
    return order.id;
  });
}

export type EventResult =
  | { handled: "duplicate" }
  | { handled: "ignored" }
  | { handled: "processed"; orderId: string | null; paid: boolean; result?: SettleResult["outcome"] };

/**
 * Applies one verified payment event. The event id is saved in the same transaction, so the same
 * event never creates two orders and a crash halfway leaves nothing behind (FR-SHOP-06).
 */
export async function applyPaymentEvent(
  db: Db,
  provider: ProviderName,
  event: PaymentEvent,
  delivery: DeliverySettings,
): Promise<EventResult> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(webhookEvents)
      .values({ provider, eventId: event.eventId, type: event.rawType })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id });
    if (inserted.length === 0) return { handled: "duplicate" } as const;

    const lookup: OrderLookup = {
      provider,
      providerOrderId: event.providerOrderId,
      orderRef: event.orderRef,
      captureId: event.captureId,
    };

    if (event.type === "paid") {
      if (!event.captureId) return { handled: "processed", orderId: null, paid: false } as const;
      const result = await settleOrderPaid(tx as unknown as Db, { ...lookup, captureId: event.captureId, amountCents: event.amountCents }, delivery);
      return {
        handled: "processed",
        orderId: result.outcome === "not_found" ? null : result.orderId,
        paid: result.outcome === "paid",
        result: result.outcome,
      } as const;
    }
    if (event.type === "failed") {
      const orderId = await settleOrderFailed(tx as unknown as Db, lookup);
      return { handled: "processed", orderId, paid: false } as const;
    }
    if (event.type === "refunded" || event.type === "disputed") {
      const orderId = await settleOrderReversed(tx as unknown as Db, lookup, event.type);
      return { handled: "processed", orderId, paid: false } as const;
    }
    return { handled: "ignored" } as const;
  });
}

/* ------------------------------------------------------------------ reading an order */

export type OrderDownload = {
  /** The personal address token; used in `/download/<token>`. */
  token: string;
  expiresAt: Date;
  downloadsLeft: number;
  /** False when the link has expired, is used up or was cancelled. */
  usable: boolean;
};

export type OrderItemView = {
  itemId: string;
  songId: string;
  slug: string;
  title: string;
  /** The song's cover, so the receipt shows the same artwork as the album or the single. */
  coverKey: string | null;
  format: string;
  priceCents: number;
  download: OrderDownload | null;
};

export type OrderView = {
  id: string;
  number: string;
  token: string;
  status: "created" | "paid" | "failed" | "refunded" | "disputed";
  email: string;
  provider: ProviderName;
  providerOrderId: string;
  providerCaptureId: string | null;
  locale: string;
  createdAt: Date;
  amountCents: number;
  vatCents: number;
  netCents: number;
  currency: string;
  album: { slug: string; title: string } | null;
  items: OrderItemView[];
};

async function buildView(db: Db, order: typeof orders.$inferSelect): Promise<OrderView> {
  const items = await db
    .select({
      itemId: orderItems.id,
      songId: orderItems.songId,
      slug: songs.slug,
      title: songs.title,
      coverKey: songs.coverKey,
      format: orderItems.format,
      priceCents: orderItems.priceCents,
    })
    .from(orderItems)
    .innerJoin(songs, eq(songs.id, orderItems.songId))
    .where(eq(orderItems.orderId, order.id))
    .orderBy(orderItems.createdAt);
  const links = await db
    .select()
    .from(downloadTokens)
    .where(eq(downloadTokens.orderId, order.id))
    .orderBy(desc(downloadTokens.createdAt));
  const now = Date.now();

  return {
    id: order.id,
    number: orderNumber(order.id, order.createdAt),
    token: deriveToken("order", order.id),
    status: order.status,
    email: order.email,
    provider: order.provider,
    providerOrderId: order.providerOrderId,
    providerCaptureId: order.providerCaptureId,
    locale: order.locale,
    createdAt: order.createdAt,
    amountCents: order.amountCents,
    vatCents: order.vatCents,
    netCents: order.amountCents - order.vatCents,
    currency: order.currency,
    album: order.albumSlug && order.albumTitle ? { slug: order.albumSlug, title: order.albumTitle } : null,
    items: items.map((item) => {
      // The newest link for this song and format is the one that counts.
      const link = links.find((candidate) => candidate.songId === item.songId && candidate.format === item.format);
      return {
        ...item,
        download: link
          ? {
              token: deriveToken("download", link.id),
              expiresAt: link.expiresAt,
              downloadsLeft: link.downloadsLeft,
              usable:
                order.status === "paid" && !link.revoked && link.downloadsLeft > 0 && link.expiresAt.getTime() > now,
            }
          : null,
      };
    }),
  };
}

/** The private order page (FR-SHOP-10): found by its token, never by a guessable number. */
export async function getOrderByToken(db: Db, token: string): Promise<OrderView | null> {
  const [order] = await db.select().from(orders).where(eq(orders.tokenHash, hashToken(token))).limit(1);
  return order ? buildView(db, order) : null;
}

export async function getOrderById(db: Db, id: string): Promise<OrderView | null> {
  if (!isUuid(id)) return null;
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return order ? buildView(db, order) : null;
}

/** The signed-in listener's orders, newest first (FR-ACC-02). Unpaid attempts are left out. */
export async function listOrdersForAccount(db: Db, accountId: string): Promise<OrderView[]> {
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.accountId, accountId), inArray(orders.status, ["paid", "refunded", "disputed"])))
    .orderBy(desc(orders.createdAt))
    .limit(100);
  return Promise.all(rows.map((row) => buildView(db, row)));
}

/* ------------------------------------------------------------------ downloading */

export type ConsumeResult =
  | { ok: true; key: string; filename: string; orderId: string; downloadsLeft: number }
  | { ok: false; reason: "invalid" | "expired" | "used" | "cancelled" | "unavailable" };

export type DownloadFile = { key: string; filename: string };

function safeFilename(title: string, format: string): string {
  const clean = title.replace(/[^\p{L}\p{N} ._()-]+/gu, "").trim().slice(0, 80) || "song";
  return `Daddy Bailando - ${clean}.${format}`;
}

/**
 * Checks a personal download link and uses up one of its downloads (FR-SHOP-09). When provided,
 * prepareFile runs before the count is decremented so signing failures do not spend a download.
 */
export async function consumeDownload(
  db: Db,
  token: string,
  prepareFile?: (file: DownloadFile) => Promise<boolean>,
): Promise<ConsumeResult> {
  const [row] = await db
    .select({
      id: downloadTokens.id,
      orderId: downloadTokens.orderId,
      format: downloadTokens.format,
      expiresAt: downloadTokens.expiresAt,
      downloadsLeft: downloadTokens.downloadsLeft,
      revoked: downloadTokens.revoked,
      status: orders.status,
      title: songs.title,
      formats: songs.formats,
      masterKeys: songs.masterKeys,
      originalKey: songs.originalKey,
    })
    .from(downloadTokens)
    .innerJoin(orders, eq(orders.id, downloadTokens.orderId))
    .innerJoin(songs, eq(songs.id, downloadTokens.songId))
    .where(eq(downloadTokens.tokenHash, hashToken(token)))
    .limit(1);

  if (!row) return { ok: false, reason: "invalid" };
  if (row.revoked || row.status !== "paid") return { ok: false, reason: "cancelled" };
  if (row.expiresAt.getTime() <= Date.now()) return { ok: false, reason: "expired" };
  if (row.downloadsLeft <= 0) return { ok: false, reason: "used" };
  const key = downloadKey(row, row.format);
  if (!key) return { ok: false, reason: "unavailable" };
  const filename = safeFilename(row.title, row.format);
  if (prepareFile && !(await prepareFile({ key, filename }))) return { ok: false, reason: "unavailable" };

  const [used] = await db
    .update(downloadTokens)
    .set({ downloadsLeft: sql`${downloadTokens.downloadsLeft} - 1` })
    .where(
      and(
        eq(downloadTokens.id, row.id),
        eq(downloadTokens.revoked, false),
        gt(downloadTokens.downloadsLeft, 0),
        gt(downloadTokens.expiresAt, sql`now()`),
      ),
    )
    .returning({ downloadsLeft: downloadTokens.downloadsLeft });
  if (!used) return { ok: false, reason: "used" };
  return { ok: true, key, filename, orderId: row.orderId, downloadsLeft: used.downloadsLeft };
}

/** Download links that went wrong still give the visitor the way to the order page. */
export async function orderForDownload(db: Db, token: string): Promise<{ orderToken: string; locale: string } | null> {
  const [row] = await db
    .select({ orderId: downloadTokens.orderId, locale: orders.locale })
    .from(downloadTokens)
    .innerJoin(orders, eq(orders.id, downloadTokens.orderId))
    .where(eq(downloadTokens.tokenHash, hashToken(token)))
    .limit(1);
  return row ? { orderToken: deriveToken("order", row.orderId), locale: row.locale } : null;
}

/* ------------------------------------------------------------------ admin */

export type AdminOrderRow = {
  id: string;
  number: string;
  createdAt: Date;
  email: string;
  status: OrderView["status"];
  provider: ProviderName;
  providerOrderId: string;
  providerCaptureId: string | null;
  amountCents: number;
  vatCents: number;
  currency: string;
  songs: string[];
};

export type AdminOrderFilter = {
  status?: OrderView["status"];
  q?: string;
  from?: Date;
  to?: Date;
  limit?: number;
  offset?: number;
};

export async function listOrdersAdmin(db: Db, filter: AdminOrderFilter = {}): Promise<AdminOrderRow[]> {
  const conditions = [];
  if (filter.status) conditions.push(eq(orders.status, filter.status));
  if (filter.from) conditions.push(sql`${orders.createdAt} >= ${filter.from}`);
  if (filter.to) conditions.push(sql`${orders.createdAt} < ${filter.to}`);
  const q = filter.q?.trim();
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(orders.email, like),
        ilike(orders.providerOrderId, like),
        ilike(orders.providerCaptureId, like),
        sql`${orders.id}::text ilike ${like}`,
      ),
    );
  }
  const rows = await db
    .select()
    .from(orders)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(filter.limit ?? 200)
    .offset(filter.offset ?? 0);
  if (rows.length === 0) return [];

  const titles = await db
    .select({ orderId: orderItems.orderId, title: songs.title, format: orderItems.format })
    .from(orderItems)
    .innerJoin(songs, eq(songs.id, orderItems.songId))
    .where(inArray(orderItems.orderId, rows.map((row) => row.id)));

  return rows.map((row) => ({
    id: row.id,
    number: orderNumber(row.id, row.createdAt),
    createdAt: row.createdAt,
    email: row.email,
    status: row.status,
    provider: row.provider,
    providerOrderId: row.providerOrderId,
    providerCaptureId: row.providerCaptureId,
    amountCents: row.amountCents,
    vatCents: row.vatCents,
    currency: row.currency,
    songs: titles.filter((item) => item.orderId === row.id).map((item) => `${item.title} (${item.format})`),
  }));
}

/** Gives the buyer more time and more downloads on the current links (FR-SHOP-11). */
export async function extendDownloadLinks(db: Db, orderId: string, delivery: DeliverySettings): Promise<number> {
  const expiresAt = new Date(Date.now() + delivery.expiryDays * 86_400_000);
  const rows = await db
    .update(downloadTokens)
    .set({ expiresAt, downloadsLeft: delivery.limit })
    .where(and(eq(downloadTokens.orderId, orderId), eq(downloadTokens.revoked, false)))
    .returning({ id: downloadTokens.id });
  return rows.length;
}

/** Cancels every link of the order without touching its payment status (FR-SHOP-11). */
export async function cancelDownloadLinks(db: Db, orderId: string): Promise<void> {
  await db.update(downloadTokens).set({ revoked: true }).where(eq(downloadTokens.orderId, orderId));
}

/** Marks the order refunded after the provider has paid the money back (FR-SHOP-11). */
export async function markRefunded(db: Db, orderId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) return false;
    await tx.update(orders).set({ status: "refunded" }).where(eq(orders.id, orderId));
    await tx.update(downloadTokens).set({ revoked: true }).where(eq(downloadTokens.orderId, orderId));
    return true;
  });
}

/**
 * Removes unpaid checkout rows that were never paid (visitor closed the payment page). Keeps the
 * orders table tidy; paid rows and their download links are never touched.
 */
export async function purgeAbandonedOrders(db: Db, olderThanDays = 3): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanDays * 86_400_000);
  return db.transaction(async (tx) => {
    const stale = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.status, "created"), sql`${orders.createdAt} < ${cutoff}`));
    if (stale.length === 0) return 0;
    const ids = stale.map((row) => row.id);
    await tx.delete(orderItems).where(inArray(orderItems.orderId, ids));
    await tx.delete(orders).where(inArray(orders.id, ids));
    return ids.length;
  });
}
