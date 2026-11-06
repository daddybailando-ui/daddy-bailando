import type { SongFormat, SongSummary } from "@/lib/types";

/** What a signed-out visitor tried to do. It is finished after they sign in. */
export type PendingAction =
  | { type: "playlist"; song: SongSummary }
  | { type: "buy"; song: SongSummary; format?: SongFormat }
  | { type: "play"; song: SongSummary };

export type StoredPending = { action: PendingAction; savedAt: number };

export const PENDING_KEY = "db.pendingAction";
/** Long enough to open an email link and come back; short enough that old attempts are forgotten. */
export const PENDING_TTL_MS = 15 * 60 * 1000;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const FORMATS: ReadonlyArray<string> = ["m4a", "mp3", "wav"];

function isSong(value: unknown): value is SongSummary {
  if (!value || typeof value !== "object") return false;
  const song = value as Record<string, unknown>;
  return (
    typeof song.id === "string" &&
    typeof song.slug === "string" &&
    typeof song.title === "string" &&
    typeof song.priceCents === "number" &&
    Array.isArray(song.formats)
  );
}

/** Checks data read back from the browser: it is only ever used to reopen a dialog for a public song. */
export function parsePending(raw: string | null, now: number): PendingAction | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const stored = data as Partial<StoredPending>;
    if (typeof stored.savedAt !== "number" || now - stored.savedAt > PENDING_TTL_MS || stored.savedAt > now + 60_000) {
      return null;
    }
    const action = stored.action as Record<string, unknown> | undefined;
    if (!action || !isSong(action.song)) return null;
    if (action.type === "playlist" || action.type === "play") {
      return { type: action.type, song: action.song };
    }
    if (action.type === "buy") {
      const format = typeof action.format === "string" && FORMATS.includes(action.format) ? (action.format as SongFormat) : undefined;
      return { type: "buy", song: action.song, ...(format ? { format } : {}) };
    }
    return null;
  } catch {
    return null;
  }
}

export function savePending(action: PendingAction, storage: StorageLike, now = Date.now()): void {
  try {
    storage.setItem(PENDING_KEY, JSON.stringify({ action, savedAt: now } satisfies StoredPending));
  } catch {
    // Storage can be full or blocked; the visitor simply has to repeat the click after signing in.
  }
}

export function loadPending(storage: StorageLike, now = Date.now()): PendingAction | null {
  try {
    return parsePending(storage.getItem(PENDING_KEY), now);
  } catch {
    return null;
  }
}

export function clearPending(storage: StorageLike): void {
  try {
    storage.removeItem(PENDING_KEY);
  } catch {
    // Nothing to clear.
  }
}
