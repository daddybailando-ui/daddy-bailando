"use client";

import { useSyncExternalStore } from "react";
import { playerStore, type PlayerSnapshot } from "@/lib/player/store";

export function usePlayer(): PlayerSnapshot {
  return useSyncExternalStore(playerStore.subscribe, playerStore.getSnapshot, playerStore.getServerSnapshot);
}

/** Playback position in seconds. Subscribing re-renders on every tick, so use it in the player only. */
export function usePlayerPosition(): number {
  return useSyncExternalStore(playerStore.subscribeTime, playerStore.getPosition, () => 0);
}
