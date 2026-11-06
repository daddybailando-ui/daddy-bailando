import type { SongSummary } from "@/lib/types";

/** Pure queue rules for the player (FR-PLAY-05). `index` is -1 when the queue is empty. */
export type RepeatMode = "off" | "all" | "one";

export type QueueState = {
  items: SongSummary[];
  index: number;
};

export const EMPTY_QUEUE: QueueState = { items: [], index: -1 };

/** Playing a library or playlist queues all its songs in order, starting at the chosen song. */
export function replaceQueue(songs: ReadonlyArray<SongSummary>, startId: string): QueueState {
  const items = songs.filter((song) => !song.upcoming);
  const index = items.findIndex((song) => song.id === startId);
  if (index === -1) return EMPTY_QUEUE;
  return { items, index };
}

/** "Add to queue": at the end. An empty queue gets the song as its current, paused item. */
export function addToEnd(state: QueueState, song: SongSummary): QueueState {
  if (state.items.length === 0) return { items: [song], index: 0 };
  return { ...state, items: [...state.items, song] };
}

/** "Play next": directly after the current song. */
export function playNext(state: QueueState, song: SongSummary): QueueState {
  if (state.items.length === 0) return { items: [song], index: 0 };
  const items = [...state.items];
  items.splice(state.index + 1, 0, song);
  return { ...state, items };
}

/** Removes one entry. The current entry cannot be removed; the interface hides that button. */
export function removeAt(state: QueueState, position: number): QueueState {
  if (position < 0 || position >= state.items.length || position === state.index) return state;
  const items = state.items.filter((_, i) => i !== position);
  return { items, index: position < state.index ? state.index - 1 : state.index };
}

/** Index to play after the current one, or null when the queue ends. */
export function nextIndex(
  state: QueueState,
  options: { repeat: RepeatMode; shuffle: boolean; random?: () => number },
): number | null {
  const { items, index } = state;
  if (items.length === 0) return null;
  if (options.shuffle && items.length > 1) {
    const random = options.random ?? Math.random;
    const pick = Math.floor(random() * (items.length - 1));
    return pick >= index ? pick + 1 : pick;
  }
  if (index + 1 < items.length) return index + 1;
  return options.repeat === "all" ? 0 : null;
}

/** Index of the previous song; the first song restarts itself (the caller seeks to 0). */
export function previousIndex(state: QueueState, repeat: RepeatMode): number {
  if (state.index > 0) return state.index - 1;
  return repeat === "all" && state.items.length > 1 ? state.items.length - 1 : 0;
}
