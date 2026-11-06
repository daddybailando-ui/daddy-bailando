import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { accounts, plans, songs, subscriptions } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import {
  addSongToPlaylist,
  createPlaylist,
  deletePlaylist,
  getPlaylist,
  getPlaylistLimits,
  listPlaylists,
  removeSongFromPlaylist,
  renamePlaylist,
  reorderPlaylistSongs,
  reorderPlaylists,
} from "./playlists";

describe("playlists (FR-ACC-03 to 05, 10)", () => {
  let db: Db;
  let me: string;
  let other: string;
  let songIds: string[] = [];
  let draftId: string;

  beforeAll(async () => {
    db = await createTestDb();
    const [a, b] = await db
      .insert(accounts)
      .values([
        { email: "me@example.com", authUserId: "11111111-1111-4111-8111-111111111111" },
        { email: "other@example.com", authUserId: "22222222-2222-4222-8222-222222222222" },
      ])
      .returning({ id: accounts.id });
    me = a?.id ?? "";
    other = b?.id ?? "";

    const rows = await db
      .insert(songs)
      .values(
        Array.from({ length: 4 }, (_, i) => ({
          slug: `song-${i}`,
          catalogueId: `DB-00${i}`,
          title: `Song ${i}`,
          rightsHolder: "Daddy Bailando",
          lengthSeconds: 180,
          status: "published" as const,
          style: "Reggae",
        })),
      )
      .returning({ id: songs.id });
    songIds = rows.map((row) => row.id);

    const [draft] = await db
      .insert(songs)
      .values({ slug: "draft", catalogueId: "DB-099", title: "Draft", rightsHolder: "Daddy Bailando", lengthSeconds: 100, status: "draft", style: "Reggae" })
      .returning({ id: songs.id });
    draftId = draft?.id ?? "";

    await db.insert(plans).values([
      { key: "free", name: "Free listener", playlistLimit: 3, playlistSongLimit: 2 },
      { key: "all-access", name: "All-access", priceMonthCents: 499, playlistLimit: null, playlistSongLimit: null },
    ]);
  }, 60_000);

  it("creates, renames and lists playlists in order", async () => {
    const first = await createPlaylist(db, me, "  Morning   mix ");
    expect(first.ok && first.value.title).toBe("Morning mix");
    const second = await createPlaylist(db, me, "Party", songIds[0]);
    expect(second.ok && second.value.songCount).toBe(1);

    expect((await createPlaylist(db, me, "   ")).ok).toBe(false);
    expect((await createPlaylist(db, me, "x".repeat(81))).ok).toBe(false);

    if (!first.ok) throw new Error("setup");
    const renamed = await renamePlaylist(db, me, first.value.id, "Sunrise");
    expect(renamed.ok).toBe(true);
    const list = await listPlaylists(db, me, songIds[0]);
    expect(list.map((p) => [p.title, p.songCount, p.hasSong])).toEqual([
      ["Sunrise", 0, false],
      ["Party", 1, true],
    ]);
  });

  it("stops at the free playlist limit and shows the error code", async () => {
    expect((await createPlaylist(db, me, "Third")).ok).toBe(true);
    const fourth = await createPlaylist(db, me, "Fourth");
    expect(fourth).toEqual({ ok: false, error: "playlist_limit" });
  });

  it("stops at the free song limit, ignores repeats and never adds unpublished songs", async () => {
    const [party] = await listPlaylists(db, me);
    const second = (await listPlaylists(db, me))[1];
    const id = second?.id ?? party?.id ?? "";
    expect((await addSongToPlaylist(db, me, id, songIds[0] ?? "")).ok).toBe(true);
    expect(await addSongToPlaylist(db, me, id, songIds[1] ?? "")).toEqual({ ok: true, value: { songCount: 2 } });
    expect(await addSongToPlaylist(db, me, id, songIds[2] ?? "")).toEqual({ ok: false, error: "song_limit" });
    expect(await addSongToPlaylist(db, me, id, draftId)).toEqual({ ok: false, error: "not_found" });
  });

  it("applies the subscriber plan when there is an active subscription", async () => {
    const [plan] = await db.select().from(plans);
    const all = (await db.select().from(plans)).find((row) => row.key === "all-access") ?? plan;
    await db.insert(subscriptions).values({ accountId: me, planId: all?.id ?? "", providerSubscriptionId: "sub_1", status: "active" });
    expect(await getPlaylistLimits(db, me)).toEqual({ playlistLimit: null, songLimit: null });
    expect((await createPlaylist(db, me, "Fourth")).ok).toBe(true);
    expect(await getPlaylistLimits(db, other)).toEqual({ playlistLimit: 3, songLimit: 2 });
  });

  it("reorders songs and playlists, and only accepts the exact set", async () => {
    const created = await createPlaylist(db, me, "Order");
    if (!created.ok) throw new Error("setup");
    const id = created.value.id;
    for (const songId of songIds) await addSongToPlaylist(db, me, id, songId);
    const wanted = [...songIds].reverse();
    expect(await reorderPlaylistSongs(db, me, id, wanted)).toBe(true);
    expect((await getPlaylist(db, me, id))?.songs.map((song) => song.id)).toEqual(wanted);
    expect(await reorderPlaylistSongs(db, me, id, wanted.slice(1))).toBe(false);
    expect(await reorderPlaylistSongs(db, me, id, [...wanted.slice(1), draftId])).toBe(false);

    const lists = await listPlaylists(db, me);
    const reversed = lists.map((p) => p.id).reverse();
    expect(await reorderPlaylists(db, me, reversed)).toBe(true);
    expect((await listPlaylists(db, me)).map((p) => p.id)).toEqual(reversed);
    expect(await reorderPlaylists(db, me, reversed.slice(1))).toBe(false);
  });

  it("removes songs and deletes playlists", async () => {
    const [list] = await listPlaylists(db, me);
    const id = list?.id ?? "";
    await addSongToPlaylist(db, me, id, songIds[3] ?? "");
    expect(await removeSongFromPlaylist(db, me, id, songIds[3] ?? "")).toBe(true);
    expect(await removeSongFromPlaylist(db, me, id, songIds[3] ?? "")).toBe(false);
    expect(await deletePlaylist(db, me, id)).toBe(true);
    expect(await deletePlaylist(db, me, id)).toBe(false);
  });

  it("never lets one account touch another account's playlist", async () => {
    const mine = await createPlaylist(db, other, "Private", songIds[0]);
    if (!mine.ok) throw new Error("setup");
    const id = mine.value.id;
    expect(await getPlaylist(db, me, id)).toBeNull();
    expect(await renamePlaylist(db, me, id, "Mine now")).toEqual({ ok: false, error: "not_found" });
    expect(await addSongToPlaylist(db, me, id, songIds[1] ?? "")).toEqual({ ok: false, error: "not_found" });
    expect(await removeSongFromPlaylist(db, me, id, songIds[0] ?? "")).toBe(false);
    expect(await reorderPlaylistSongs(db, me, id, [songIds[0] ?? ""])).toBe(false);
    expect(await deletePlaylist(db, me, id)).toBe(false);
    expect((await getPlaylist(db, other, id))?.songs).toHaveLength(1);
  });
});
