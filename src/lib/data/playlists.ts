import { and, asc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { playlistItems, playlists, plans, songs, subscriptions } from "@/lib/db/schema";
import { summaryColumns, toSummary } from "@/lib/library/db";
import {
  atLimit,
  cleanPlaylistTitle,
  type PlaylistLimits,
  type PlaylistResult,
  type PlaylistSummary,
} from "@/lib/playlists-shared";
import { SAMPLE_PLANS } from "@/lib/plans-shared";
import type { SongSummary } from "@/lib/types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const FREE_PLAN = SAMPLE_PLANS[0];
// Drizzle leaves the table name off columns in single-table selects, which would point at the inner table in a subquery.
const outerPlaylistId = sql.raw('"playlists"."id"');

/**
 * The limits that apply to this account (FR-ACC-05): the plan of an active subscription, otherwise
 * the free plan. Nothing here is typed in; it all comes from the plans table.
 */
export async function getPlaylistLimits(db: Db | Tx, accountId: string): Promise<PlaylistLimits> {
  const [subscribed] = await db
    .select({ playlistLimit: plans.playlistLimit, songLimit: plans.playlistSongLimit })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(
      and(
        eq(subscriptions.accountId, accountId),
        inArray(subscriptions.status, ["active", "trialing"]),
        or(isNull(subscriptions.periodEnd), gt(subscriptions.periodEnd, sql`now()`)),
      ),
    )
    .limit(1);
  if (subscribed) return subscribed;

  const [free] = await db
    .select({ playlistLimit: plans.playlistLimit, songLimit: plans.playlistSongLimit })
    .from(plans)
    .where(eq(plans.key, "free"))
    .limit(1);
  if (free) return free;
  return { playlistLimit: FREE_PLAN?.playlistLimit ?? 3, songLimit: FREE_PLAN?.playlistSongLimit ?? 50 };
}

/** Serialises changes per account so two requests cannot both slip under a limit. */
async function lockAccount(tx: Tx, accountId: string): Promise<void> {
  await tx.execute(sql`select id from accounts where id = ${accountId} for update`);
}

async function ownsPlaylist(db: Db | Tx, accountId: string, playlistId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: playlists.id })
    .from(playlists)
    .where(and(eq(playlists.id, playlistId), eq(playlists.accountId, accountId)))
    .limit(1);
  return Boolean(row);
}

export async function listPlaylists(db: Db, accountId: string, songId?: string): Promise<PlaylistSummary[]> {
  const rows = await db
    .select({
      id: playlists.id,
      title: playlists.title,
      songCount: sql<number>`(select count(*)::int from playlist_items i where i.playlist_id = ${outerPlaylistId})`,
      hasSong: songId
        ? sql<boolean>`exists (select 1 from playlist_items i where i.playlist_id = ${outerPlaylistId} and i.song_id = ${songId})`
        : sql<boolean>`false`,
    })
    .from(playlists)
    .where(eq(playlists.accountId, accountId))
    .orderBy(asc(playlists.position), asc(playlists.createdAt), asc(playlists.id));
  return rows.map((row) => ({ id: row.id, title: row.title, songCount: row.songCount, ...(songId ? { hasSong: row.hasSong } : {}) }));
}

async function songIsAvailable(db: Db | Tx, songId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: songs.id })
    .from(songs)
    .where(and(eq(songs.id, songId), eq(songs.status, "published")))
    .limit(1);
  return Boolean(row);
}

async function insertSong(tx: Tx, playlistId: string, songId: string): Promise<void> {
  const [last] = await tx
    .select({ max: sql<number>`coalesce(max(${playlistItems.position}), -1)::int` })
    .from(playlistItems)
    .where(eq(playlistItems.playlistId, playlistId));
  await tx.insert(playlistItems).values({ playlistId, songId, position: (last?.max ?? -1) + 1 });
}

/** Creates a playlist, optionally with its first song (FR-ACC-03, FR-ACC-04). */
export async function createPlaylist(
  db: Db,
  accountId: string,
  rawTitle: unknown,
  firstSongId?: string,
): Promise<PlaylistResult<PlaylistSummary>> {
  const title = cleanPlaylistTitle(rawTitle);
  if (!title) return { ok: false, error: "invalid" };
  return db.transaction(async (tx) => {
    await lockAccount(tx, accountId);
    const limits = await getPlaylistLimits(tx, accountId);
    const [count] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(playlists)
      .where(eq(playlists.accountId, accountId));
    if (atLimit(count?.n ?? 0, limits.playlistLimit)) return { ok: false, error: "playlist_limit" } as const;
    if (firstSongId && !(await songIsAvailable(tx, firstSongId))) return { ok: false, error: "not_found" } as const;
    if (limits.songLimit !== null && limits.songLimit < 1 && firstSongId) return { ok: false, error: "song_limit" } as const;

    const [last] = await tx
      .select({ max: sql<number>`coalesce(max(${playlists.position}), -1)::int` })
      .from(playlists)
      .where(eq(playlists.accountId, accountId));
    const [created] = await tx
      .insert(playlists)
      .values({ accountId, title, position: (last?.max ?? -1) + 1 })
      .returning({ id: playlists.id, title: playlists.title });
    if (!created) throw new Error("Could not create the playlist");
    if (firstSongId) await insertSong(tx, created.id, firstSongId);
    return {
      ok: true,
      value: { id: created.id, title: created.title, songCount: firstSongId ? 1 : 0, ...(firstSongId ? { hasSong: true } : {}) },
    } as const;
  });
}

export async function renamePlaylist(db: Db, accountId: string, playlistId: string, rawTitle: unknown): Promise<PlaylistResult<{ title: string }>> {
  const title = cleanPlaylistTitle(rawTitle);
  if (!title) return { ok: false, error: "invalid" };
  const updated = await db
    .update(playlists)
    .set({ title, updatedAt: new Date() })
    .where(and(eq(playlists.id, playlistId), eq(playlists.accountId, accountId)))
    .returning({ id: playlists.id });
  return updated.length > 0 ? { ok: true, value: { title } } : { ok: false, error: "not_found" };
}

export async function deletePlaylist(db: Db, accountId: string, playlistId: string): Promise<boolean> {
  const removed = await db
    .delete(playlists)
    .where(and(eq(playlists.id, playlistId), eq(playlists.accountId, accountId)))
    .returning({ id: playlists.id });
  return removed.length > 0;
}

/** Adds a song to one of the account's playlists. Adding a song that is already there is a no-op. */
export async function addSongToPlaylist(
  db: Db,
  accountId: string,
  playlistId: string,
  songId: string,
): Promise<PlaylistResult<{ songCount: number }>> {
  return db.transaction(async (tx) => {
    await lockAccount(tx, accountId);
    if (!(await ownsPlaylist(tx, accountId, playlistId))) return { ok: false, error: "not_found" } as const;
    if (!(await songIsAvailable(tx, songId))) return { ok: false, error: "not_found" } as const;

    const [existing] = await tx
      .select({ id: playlistItems.id })
      .from(playlistItems)
      .where(and(eq(playlistItems.playlistId, playlistId), eq(playlistItems.songId, songId)))
      .limit(1);
    const [count] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(playlistItems)
      .where(eq(playlistItems.playlistId, playlistId));
    const current = count?.n ?? 0;
    if (existing) return { ok: true, value: { songCount: current } } as const;

    const limits = await getPlaylistLimits(tx, accountId);
    if (atLimit(current, limits.songLimit)) return { ok: false, error: "song_limit" } as const;
    await insertSong(tx, playlistId, songId);
    return { ok: true, value: { songCount: current + 1 } } as const;
  });
}

export async function removeSongFromPlaylist(db: Db, accountId: string, playlistId: string, songId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await ownsPlaylist(tx, accountId, playlistId))) return false;
    const removed = await tx
      .delete(playlistItems)
      .where(and(eq(playlistItems.playlistId, playlistId), eq(playlistItems.songId, songId)))
      .returning({ id: playlistItems.id });
    return removed.length > 0;
  });
}

export type PlaylistDetail = { id: string; title: string; songs: SongSummary[] };

/** A playlist with its songs in order. Songs that have since been unpublished drop out of the list. */
export async function getPlaylist(db: Db, accountId: string, playlistId: string): Promise<PlaylistDetail | null> {
  const [playlist] = await db
    .select({ id: playlists.id, title: playlists.title })
    .from(playlists)
    .where(and(eq(playlists.id, playlistId), eq(playlists.accountId, accountId)))
    .limit(1);
  if (!playlist) return null;
  const rows = await db
    .select(summaryColumns)
    .from(playlistItems)
    .innerJoin(songs, eq(songs.id, playlistItems.songId))
    .where(and(eq(playlistItems.playlistId, playlistId), eq(songs.status, "published")))
    .orderBy(asc(playlistItems.position), asc(playlistItems.createdAt));
  return { id: playlist.id, title: playlist.title, songs: rows.map(toSummary) };
}

/** Saves a new song order. The list must contain exactly the songs that are in the playlist. */
export async function reorderPlaylistSongs(db: Db, accountId: string, playlistId: string, songIds: string[]): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await ownsPlaylist(tx, accountId, playlistId))) return false;
    const current = await tx
      .select({ songId: playlistItems.songId })
      .from(playlistItems)
      .where(eq(playlistItems.playlistId, playlistId));
    const wanted = new Set(songIds);
    if (wanted.size !== songIds.length || wanted.size !== current.length || current.some((row) => !wanted.has(row.songId))) {
      return false;
    }
    for (const [position, songId] of songIds.entries()) {
      await tx
        .update(playlistItems)
        .set({ position })
        .where(and(eq(playlistItems.playlistId, playlistId), eq(playlistItems.songId, songId)));
    }
    return true;
  });
}

/** Saves a new order of the account's playlists. */
export async function reorderPlaylists(db: Db, accountId: string, playlistIds: string[]): Promise<boolean> {
  return db.transaction(async (tx) => {
    const current = await tx.select({ id: playlists.id }).from(playlists).where(eq(playlists.accountId, accountId));
    const wanted = new Set(playlistIds);
    if (wanted.size !== playlistIds.length || wanted.size !== current.length || current.some((row) => !wanted.has(row.id))) {
      return false;
    }
    for (const [position, id] of playlistIds.entries()) {
      await tx
        .update(playlists)
        .set({ position })
        .where(and(eq(playlists.id, id), eq(playlists.accountId, accountId)));
    }
    return true;
  });
}
