import type { SongFormat, SongSummary } from "@/lib/types";

/** What a signed-out visitor tried to do. It is finished after they sign in. */
export type PendingAction =
  | { type: "playlist"; song: SongSummary }
  | { type: "buy"; song: SongSummary; format?: SongFormat }
  | { type: "buy-many"; items: ReadonlyArray<{ song: SongSummary; format: SongFormat }>; source?: "cart" }
  | { type: "buy-album"; albumSlug: string; albumTitle: string }
  | { type: "play"; song: SongSummary };

export type StoredPending = { action: PendingAction; savedAt: number };

export const PENDING_KEY = "db.pendingAction";
/** Long enough to open an email link and come back; short enough that old attempts are forgotten. */
export const PENDING_TTL_MS = 15 * 60 * 1000;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const FORMATS: ReadonlyArray<SongFormat> = ["m4a", "mp3", "wav"];
const MAX_BUY_ITEMS = 50;

function isSongFormat(value: unknown): value is SongFormat {
  return typeof value === "string" && FORMATS.some((format) => format === value);
}

function isSong(value: unknown): value is SongSummary {
  if (!value || typeof value !== "object") return false;
  const song = value as Record<string, unknown>;
  return (
    typeof song.id === "string" &&
    typeof song.slug === "string" &&
    typeof song.title === "string" &&
    typeof song.priceCents === "number" &&
    Array.isArray(song.formats) && song.formats.every(isSongFormat)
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
    if (!action) return null;
    if ((action.type === "playlist" || action.type === "play") && isSong(action.song)) {
      return { type: action.type, song: action.song };
    }
    if (action.type === "buy" && isSong(action.song)) {
      const format = isSongFormat(action.format) && action.song.formats.includes(action.format) ? action.format : undefined;
      return { type: "buy", song: action.song, ...(format ? { format } : {}) };
    }
    if (
      action.type === "buy-album" &&
      typeof action.albumSlug === "string" &&
      /^[a-z0-9][a-z0-9-]{0,199}$/.test(action.albumSlug) &&
      typeof action.albumTitle === "string" &&
      action.albumTitle.length > 0 &&
      action.albumTitle.length <= 300
    ) {
      return { type: "buy-album", albumSlug: action.albumSlug, albumTitle: action.albumTitle };
    }
    if (
      action.type === "buy-many" &&
      (action.source === undefined || action.source === "cart") &&
      Array.isArray(action.items) &&
      action.items.length > 0 &&
      action.items.length <= MAX_BUY_ITEMS
    ) {
      const items: Array<{ song: SongSummary; format: SongFormat }> = [];
      const ids = new Set<string>();
      for (const value of action.items) {
        if (!value || typeof value !== "object") return null;
        const item = value as Record<string, unknown>;
        if (
          !isSong(item.song) ||
          !isSongFormat(item.format) ||
          !item.song.formats.includes(item.format) ||
          ids.has(item.song.id)
        ) {
          return null;
        }
        ids.add(item.song.id);
        items.push({ song: item.song, format: item.format });
      }
      return { type: "buy-many", items, ...(action.source === "cart" ? { source: "cart" as const } : {}) };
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
