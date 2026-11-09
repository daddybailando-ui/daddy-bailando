"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useShell } from "@/components/shell/ShellContext";
import { initPlayer, playerActions, playerStore } from "@/lib/player/store";
import { usePlayer } from "./usePlayer";

// The bar and the sheet (with their icons, menus and waveform) load when the first song is played.
const MiniBar = dynamic(() => import("./MiniBar").then((module) => module.MiniBar));
const PlayerSheet = dynamic(() => import("./PlayerSheet").then((module) => module.PlayerSheet));

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return false;
}

/**
 * Mounts the single player for the site (FR-PLAY-01). Howler.js itself loads on the first play.
 * Keyboard: space, arrows seek 5 seconds, M mutes (FR-PLAY-13).
 */
export function PlayerRoot() {
  const player = usePlayer();
  const { setSheetOpen } = useShell();
  const [open, setOpen] = useState(false);
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const visible = player.index >= 0 && player.queue.length > 0;

  useEffect(() => {
    initPlayer();
    const root = document.documentElement;
    const unsub = playerStore.subscribeTime(() => {
      const snap = playerStore.getSnapshot();
      const ratio = snap.duration > 0 ? playerStore.getPosition() / snap.duration : 0;
      root.style.setProperty("--play-progress", ratio.toFixed(4));
    });

    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (event.key === " " || event.code === "Space") {
        const target = event.target;
        if (target instanceof HTMLElement) {
          const tag = target.tagName;
          if (tag === "BUTTON" || tag === "A" || target.getAttribute("role") === "button") return;
        }
        event.preventDefault();
        playerActions.toggle();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        playerActions.seekBy(-5);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        playerActions.seekBy(5);
        return;
      }
      if (event.key === "m" || event.key === "M") {
        playerActions.toggleMute();
      }
    }

    window.addEventListener("keydown", onKey);
    return () => {
      unsub();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--player-space",
      visible ? "calc(var(--player-h) + var(--safe-bottom))" : "0px",
    );
  }, [visible]);

  useEffect(() => {
    setSheetOpen(open);
  }, [open, setSheetOpen]);

  if (!visible) return null;

  return (
    <>
      <MiniBar
        onOpen={(opener) => {
          returnFocusTo.current = opener;
          setOpen(true);
        }}
      />
      <PlayerSheet open={open} onOpenChange={setOpen} returnFocusTo={returnFocusTo} />
    </>
  );
}
