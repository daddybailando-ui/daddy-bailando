import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { playEvents, songs } from "@/lib/db/schema";
import { isSampleSongId } from "./sample-audio";

export const STREAM_URL_SECONDS = 600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StreamResult =
  | {
      ok: true;
      url: string;
      format: "m4a" | "wav";
      /** True when the listener hears the 30 second preview instead of the full song. */
      preview: boolean;
      expiresAt: number;
    }
  | { ok: false; status: 404 | 503 };

export type StreamDeps = {
  db: Db | null;
  /** Site setting from PRD section 20: do guests hear full songs? */
  guestFullPlay: boolean;
  /** The request has a verified session (see `getSessionUser`). */
  signedIn: boolean;
  /** Site setting: do signed-in listeners hear full songs? */
  memberFullPlay: boolean;
  storageConfigured: boolean;
  sign: (key: string, expiresInSeconds: number) => Promise<string>;
  now?: () => number;
};

/**
 * Resolves a song id to a short-lived signed address (FR-PLAY-09). The browser only ever sends an
 * id; storage keys never leave the server. Unpublished songs are never streamed.
 */
export async function resolveStream(songId: string, deps: StreamDeps): Promise<StreamResult> {
  const now = deps.now?.() ?? Date.now();
  const expiresAt = now + STREAM_URL_SECONDS * 1000;

  if (!deps.db) {
    if (!isSampleSongId(songId)) return { ok: false, status: 503 };
    return { ok: true, url: `/api/sample-audio/${songId}.wav`, format: "wav", preview: true, expiresAt };
  }

  if (!UUID.test(songId)) return { ok: false, status: 404 };
  const [song] = await deps.db
    .select({
      streamKey: songs.streamKey,
      previewKey: songs.previewKey,
    })
    .from(songs)
    .where(
      and(
        eq(songs.id, songId),
        eq(songs.status, "published"),
        or(isNull(songs.releaseAt), lte(songs.releaseAt, new Date(now))),
      ),
    )
    .limit(1);
  if (!song) return { ok: false, status: 404 };

  // The full file is signed only for a verified session (or when the owner opens it to guests).
  const mayHearFull = deps.guestFullPlay || (deps.signedIn && deps.memberFullPlay);
  const wantsFull = mayHearFull && Boolean(song.streamKey);
  const key = wantsFull ? song.streamKey : song.previewKey;
  if (!key) return { ok: false, status: 404 };
  if (!deps.storageConfigured) return { ok: false, status: 503 };

  const url = await deps.sign(key, STREAM_URL_SECONDS);
  return { ok: true, url, format: "m4a", preview: !wantsFull, expiresAt };
}

const DEDUPE_SECONDS = 60;

/**
 * Stores one counted play (FR-PLAY-07). The same anonymous session cannot count the same song
 * twice within a minute, which stops a client that repeats the call.
 * Returns true when a row was written.
 */
export async function recordPlay(
  db: Db,
  input: { songId: string; sessionId: string; seconds: number; source: string | null },
): Promise<boolean> {
  if (!UUID.test(input.songId)) return false;
  const [song] = await db
    .select({ id: songs.id })
    .from(songs)
    .where(and(eq(songs.id, input.songId), eq(songs.status, "published")))
    .limit(1);
  if (!song) return false;

  const [recent] = await db
    .select({ id: playEvents.id })
    .from(playEvents)
    .where(
      and(
        eq(playEvents.songId, input.songId),
        eq(playEvents.sessionId, input.sessionId),
        sql`${playEvents.createdAt} > now() - make_interval(secs => ${DEDUPE_SECONDS})`,
      ),
    )
    .limit(1);
  if (recent) return false;

  await db.insert(playEvents).values({
    songId: input.songId,
    sessionId: input.sessionId,
    seconds: Math.round(input.seconds),
    source: input.source,
  });
  return true;
}
