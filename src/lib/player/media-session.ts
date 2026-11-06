import { coverUrl } from "@/lib/media";
import type { SongSummary } from "@/lib/types";

type Controls = {
  getSong: () => SongSummary | null;
  getPosition: () => number;
  getDuration: () => number;
  isPlaying: () => boolean;
  actions: {
    play: () => void;
    pause: () => void;
    next: () => void;
    previous: () => void;
    seek: (seconds: number) => void;
    seekBy: (delta: number) => void;
  };
  subscribe: (listener: () => void) => () => void;
};

const ARTIST = "Daddy Bailando";

/** FR-PLAY-10: title, artist, cover and controls on the lock screen and headphones. */
export function bindMediaSession(controls: Controls): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  const session = navigator.mediaSession;

  const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
    ["play", () => controls.actions.play()],
    ["pause", () => controls.actions.pause()],
    ["previoustrack", () => controls.actions.previous()],
    ["nexttrack", () => controls.actions.next()],
    ["seekbackward", (details) => controls.actions.seekBy(-(details.seekOffset ?? 10))],
    ["seekforward", (details) => controls.actions.seekBy(details.seekOffset ?? 10)],
    [
      "seekto",
      (details) => {
        if (typeof details.seekTime === "number") controls.actions.seek(details.seekTime);
      },
    ],
  ];
  for (const [action, handler] of handlers) {
    try {
      session.setActionHandler(action, handler);
    } catch {
      // Some browsers do not support every action.
    }
  }

  let shownId: string | null = null;
  let lastState: MediaSessionPlaybackState = "none";

  controls.subscribe(() => {
    const song = controls.getSong();
    if (!song) {
      session.metadata = null;
      shownId = null;
      return;
    }
    if (song.id !== shownId) {
      shownId = song.id;
      session.metadata = new MediaMetadata({
        title: song.title,
        artist: ARTIST,
        album: song.style,
        artwork: song.coverKey
          ? [
              { src: coverUrl(song.coverKey, 640, "webp"), sizes: "640x640", type: "image/webp" },
              { src: coverUrl(song.coverKey, 960, "webp"), sizes: "960x960", type: "image/webp" },
            ]
          : [],
      });
    }
    const state: MediaSessionPlaybackState = controls.isPlaying() ? "playing" : "paused";
    if (state !== lastState) {
      lastState = state;
      session.playbackState = state;
    }
    const duration = controls.getDuration();
    if (duration > 0 && typeof session.setPositionState === "function") {
      try {
        session.setPositionState({
          duration,
          position: Math.min(controls.getPosition(), duration),
          playbackRate: 1,
        });
      } catch {
        // Position state is optional.
      }
    }
  });
}
