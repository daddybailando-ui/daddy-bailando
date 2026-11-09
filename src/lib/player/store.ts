import type { Howl } from "howler";
import { z } from "zod";
import { trackEvent } from "@/lib/analytics";
import type { QueuedSong, SongSummary } from "@/lib/types";
import { bindMediaSession } from "./media-session";
import { PlayCounter } from "./play-counter";
import { PREVIEW_SECONDS, clampPreviewPosition, previewReachedEnd } from "./preview-limit";
import {
  addToEnd,
  nextIndex,
  playNext as insertNext,
  previousIndex,
  removeAt,
  replaceQueue,
  type QueueState,
  type RepeatMode,
} from "./queue";

/**
 * One audio engine for the whole site (FR-PLAY-01). This is a small external store so the audio
 * lives outside React: pages change, the music does not. Howler.js loads on first play (PRD 16).
 */
export type PlaySource = "library" | "song" | "home" | "search" | "queue" | "short_link" | "other";

export type PlayerSnapshot = {
  queue: QueuedSong[];
  /** -1 when nothing is queued. */
  index: number;
  playing: boolean;
  /** True while the first bytes load and while playback stalls (FR-PLAY-12). */
  loading: boolean;
  /** The song could not be played; the player skips to the next after 3 seconds. */
  error: boolean;
  /** The listener hears the 30 second preview, not the full song (FR-PLAY-06). */
  preview: boolean;
  /** The preview reached 30 seconds and the queue has stopped. */
  previewEnded: boolean;
  duration: number;
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
};

const INITIAL: PlayerSnapshot = {
  queue: [],
  index: -1,
  playing: false,
  loading: false,
  error: false,
  preview: false,
  previewEnded: false,
  duration: 0,
  volume: 0.9,
  muted: false,
  repeat: "off",
  shuffle: false,
};

const STORAGE_KEY = "db.player.v1";
const SESSION_KEY = "db.session";
const TICK_MS = 250;
const SKIP_AFTER_FAILURE_MS = 3000;
const REFRESH_MARGIN_MS = 30_000;
const RESTART_THRESHOLD_SECONDS = 3;

const streamSchema = z.object({
  url: z.string().min(1),
  format: z.enum(["m4a", "wav"]),
  preview: z.boolean(),
  expiresAt: z.number(),
});
type StreamInfo = z.infer<typeof streamSchema>;

const songSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/),
  slug: z.string().max(200),
  catalogueId: z.string().max(40),
  title: z.string().max(300),
  style: z.string().max(100),
  mood: z.string().nullable(),
  language: z.string(),
  year: z.number(),
  lengthSeconds: z.number(),
  coverKey: z.string().nullable(),
  priceCents: z.number(),
  formats: z.array(z.enum(["m4a", "mp3", "wav"])),
  versionLabel: z.string().nullable(),
  versionCount: z.number(),
  releaseAt: z.string().nullable(),
  upcoming: z.boolean(),
  albumTitle: z.string().max(300).nullable().optional(),
});

const storedSchema = z.object({
  song: songSchema.nullable(),
  position: z.number().min(0),
  volume: z.number().min(0).max(1),
  muted: z.boolean(),
  repeat: z.enum(["off", "all", "one"]),
  shuffle: z.boolean(),
});

let snapshot: PlayerSnapshot = INITIAL;
let position = 0;
const listeners = new Set<() => void>();
const timeListeners = new Set<() => void>();

let howl: Howl | null = null;
let loadToken = 0;
let streamInfo: StreamInfo | null = null;
let counter: PlayCounter | null = null;
let tickTimer: number | null = null;
let failTimer: number | null = null;
let pendingStartAt: number | null = null;
let startedTracked = false;
let source: PlaySource = "other";
let failStreak = 0;
let stalledTicks = 0;
let lastTickPosition = -1;
let tickCount = 0;
let initialised = false;
let channel: BroadcastChannel | null = null;
const tabId = Math.random().toString(36).slice(2);

function setState(patch: Partial<PlayerSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  for (const listener of listeners) listener();
}

function setPosition(value: number): void {
  position = value;
  for (const listener of timeListeners) listener();
}

function currentSong(): QueuedSong | null {
  return snapshot.queue[snapshot.index] ?? null;
}

function queueState(): QueueState {
  return { items: snapshot.queue, index: snapshot.index };
}

function applyQueue(state: QueueState): void {
  setState({ queue: state.items, index: state.index });
}

function persist(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        song: currentSong(),
        position,
        volume: snapshot.volume,
        muted: snapshot.muted,
        repeat: snapshot.repeat,
        shuffle: snapshot.shuffle,
      }),
    );
  } catch {
    // Storage can be blocked (private mode). The player still works.
  }
}

function sessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9_-]/g, "");
    window.sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return tabId.padEnd(8, "0");
  }
}

function reportPlay(song: SongSummary, seconds: number): void {
  trackEvent("play_30s", { song: song.catalogueId });
  void fetch("/api/play-event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ songId: song.id, sessionId: sessionId(), seconds, source }),
    keepalive: true,
  }).catch(() => undefined);
}

function clearTimers(): void {
  if (tickTimer !== null) window.clearInterval(tickTimer);
  if (failTimer !== null) window.clearTimeout(failTimer);
  tickTimer = null;
  failTimer = null;
}

function unloadHowl(): void {
  if (tickTimer !== null) window.clearInterval(tickTimer);
  tickTimer = null;
  if (howl) {
    howl.off();
    howl.unload();
    howl = null;
  }
}

function readPosition(): number {
  if (!howl) return position;
  const value = howl.seek();
  return typeof value === "number" ? value : position;
}

function startTick(): void {
  if (tickTimer !== null) return;
  stalledTicks = 0;
  lastTickPosition = -1;
  tickTimer = window.setInterval(() => {
    if (!howl) return;
    const now = readPosition();
    if (snapshot.preview && !snapshot.previewEnded && previewReachedEnd(true, now)) {
      howl.pause();
      setPosition(PREVIEW_SECONDS);
      handleEnded(true);
      return;
    }
    setPosition(snapshot.preview ? clampPreviewPosition(true, now) : now);
    const song = currentSong();
    if (counter?.tick(now) && song) reportPlay(song, counter.heardSeconds);

    // No progress for about a second while "playing" means the connection is slow (FR-PLAY-12).
    if (howl.playing() && now === lastTickPosition) stalledTicks += 1;
    else stalledTicks = 0;
    lastTickPosition = now;
    const stalled = stalledTicks >= 4;
    if (stalled !== snapshot.loading && snapshot.playing) setState({ loading: stalled });

    tickCount += 1;
    if (tickCount % 12 === 0) persist();
  }, TICK_MS);
}

async function fetchStream(songId: string): Promise<StreamInfo> {
  const response = await fetch(`/api/stream/${encodeURIComponent(songId)}`, { cache: "no-store" });
  if (!response.ok) throw new Error("stream unavailable");
  return streamSchema.parse(await response.json());
}

function expiringSoon(): boolean {
  return streamInfo !== null && Date.now() > streamInfo.expiresAt - REFRESH_MARGIN_MS;
}

function fail(): void {
  unloadHowl();
  failStreak += 1;
  setState({ loading: false, playing: false, error: true });
  const mine = loadToken;
  failTimer = window.setTimeout(() => {
    if (mine !== loadToken) return;
    // Skip to the next song after 3 seconds, but stop if the whole queue keeps failing.
    if (failStreak >= snapshot.queue.length) return;
    const next = nextIndex(queueState(), { repeat: snapshot.repeat === "one" ? "off" : snapshot.repeat, shuffle: snapshot.shuffle });
    if (next !== null) goTo(next);
  }, SKIP_AFTER_FAILURE_MS);
}

/** Loads the current song and optionally starts it. Always starts from a user action (FR-PLAY-04). */
async function loadCurrent(autoplay: boolean, startAt: number): Promise<void> {
  const song = currentSong();
  if (!song) return;
  const mine = ++loadToken;
  clearTimers();
  unloadHowl();
  pendingStartAt = null;
  setPosition(startAt);
  setState({ loading: true, error: false, playing: false, duration: song.lengthSeconds });
  setState({ loading: true, error: false, playing: false, preview: false, previewEnded: false, duration: song.lengthSeconds });

  let info: StreamInfo;
  try {
    info = await fetchStream(song.id);
  } catch {
    if (mine === loadToken) fail();
    return;
  }
  if (mine !== loadToken) return;

  const { Howl: HowlClass } = await import("howler");
  if (mine !== loadToken) return;

  streamInfo = info;
  const begin = info.preview && startAt >= PREVIEW_SECONDS ? 0 : clampPreviewPosition(info.preview, startAt);
  setPosition(begin);
  counter = new PlayCounter(info.preview ? PREVIEW_SECONDS : song.lengthSeconds, info.preview);
  setState({
    preview: info.preview,
    previewEnded: false,
    duration: info.preview ? PREVIEW_SECONDS : song.lengthSeconds,
  });
  const instance = new HowlClass({
    src: [info.url],
    format: [info.format],
    html5: true,
    preload: true,
    volume: snapshot.volume,
    mute: snapshot.muted,
    onload: () => {
      if (mine !== loadToken) return;
      const duration = instance.duration();
      if (duration > 0) {
        counter = new PlayCounter(duration, info.preview);
        const capped = info.preview ? Math.min(duration, PREVIEW_SECONDS) : duration;
        counter = new PlayCounter(capped, info.preview);
        setState({ duration: capped });
      }
      if (begin > 0) instance.seek(Math.min(begin, Math.max(0, (info.preview ? PREVIEW_SECONDS : duration) - 0.25)));
    },
    onplay: () => {
      if (mine !== loadToken) return;
      failStreak = 0;
      setState({ playing: true, loading: false, error: false });
      startTick();
      channel?.postMessage({ type: "playing", tab: tabId });
      if (!startedTracked) {
        startedTracked = true;
        trackEvent("play_started", { song: song.catalogueId, preview: info.preview });
      }
    },
    onpause: () => {
      if (mine !== loadToken) return;
      counter?.breakContinuity();
      setPosition(readPosition());
      setState({ playing: false, loading: false });
      persist();
    },
    onstop: () => {
      if (mine !== loadToken) return;
      setState({ playing: false, loading: false });
    },
    onend: () => {
      if (mine !== loadToken) return;
      trackEvent("song_finished", { song: song.catalogueId });
      handleEnded(false);
    },
    onloaderror: () => {
      if (mine === loadToken) fail();
    },
    onplayerror: () => {
      if (mine !== loadToken) return;
      // The browser blocked playback until the next tap. Resume when it unlocks.
      setState({ playing: false, loading: false });
      instance.once("unlock", () => {
        if (mine === loadToken) instance.play();
      });
    },
  });
  howl = instance;
  if (autoplay) instance.play();
  else setState({ loading: false });
}

function handleEnded(fromLimit: boolean): void {
  if (snapshot.previewEnded) return;
  if (snapshot.repeat === "one" && howl && !fromLimit) {
    counter = new PlayCounter(snapshot.duration, snapshot.preview);
    howl.seek(0);
    setPosition(0);
    howl.play();
    return;
  }
  const next = nextIndex(queueState(), { repeat: snapshot.repeat, shuffle: snapshot.shuffle });
  if (next !== null) {
    goTo(next);
    return;
  }
  if (snapshot.preview || fromLimit) {
    howl?.pause();
    if (fromLimit) setPosition(PREVIEW_SECONDS);
    setState({ playing: false, loading: false, previewEnded: true });
    persist();
    return;
  }
  // End of the queue: stop on the same song, ready to play again.
  setPosition(0);
  setState({ playing: false, loading: false, previewEnded: false });
  if (howl) howl.seek(0);
  persist();
}

function goTo(index: number): void {
  if (index < 0 || index >= snapshot.queue.length) return;
  setState({ index });
  startedTracked = false;
  void loadCurrent(true, 0);
  persist();
}

/** Same song and a fresh signed address: used after the 10 minute address ran out. */
function reloadAt(seconds: number, autoplay: boolean): void {
  void loadCurrent(autoplay, seconds);
}

export const playerActions = {
  /** Plays a song. With a list, the whole list is queued in order (FR-PLAY-05). */
  playSong(
    song: QueuedSong,
    list?: ReadonlyArray<QueuedSong>,
    from: PlaySource = "other",
    startAt = 0,
  ): void {
    if (song.upcoming) return;
    const current = currentSong();
    if (current?.id === song.id && !snapshot.error) {
      if (startAt > 0) {
        playerActions.seek(startAt);
        if (!snapshot.playing) playerActions.play();
        return;
      }
      playerActions.toggle();
      return;
    }
    const state = replaceQueue(list ?? [song], song.id);
    applyQueue(state.index === -1 ? { items: [song], index: 0 } : state);
    source = from;
    startedTracked = false;
    failStreak = 0;
    void loadCurrent(true, startAt);
    persist();
  },

  play(): void {
    if (!currentSong()) return;
    if (snapshot.previewEnded && howl) {
      howl.seek(0);
      setPosition(0);
      setState({ previewEnded: false });
    }
    if (howl && !snapshot.error) {
      if (expiringSoon()) {
        reloadAt(readPosition(), true);
        return;
      }
      howl.play();
      return;
    }
    void loadCurrent(true, pendingStartAt ?? position);
  },

  pause(): void {
    howl?.pause();
  },

  toggle(): void {
    if (snapshot.playing) playerActions.pause();
    else playerActions.play();
  },

  next(): void {
    const next = nextIndex(queueState(), { repeat: snapshot.repeat === "one" ? "off" : snapshot.repeat, shuffle: snapshot.shuffle });
    if (next !== null) goTo(next);
  },

  previous(): void {
    if (position > RESTART_THRESHOLD_SECONDS) {
      playerActions.seek(0);
      return;
    }
    const previous = previousIndex(queueState(), snapshot.repeat);
    if (previous === snapshot.index) playerActions.seek(0);
    else goTo(previous);
  },

  seek(seconds: number): void {
    const songLimit = snapshot.duration > 0 ? snapshot.duration : currentSong()?.lengthSeconds ?? 0;
    const limit = snapshot.preview ? Math.min(songLimit || PREVIEW_SECONDS, PREVIEW_SECONDS) : songLimit;
    const target = clampPreviewPosition(snapshot.preview, Math.min(seconds, limit));
    counter?.breakContinuity();
    setPosition(target);
    if (!howl) {
      pendingStartAt = target;
      persist();
      return;
    }
    if (expiringSoon()) {
      reloadAt(target, snapshot.playing);
      return;
    }
    howl.seek(target);
  },

  seekBy(delta: number): void {
    playerActions.seek(readPosition() + delta);
  },

  setVolume(value: number): void {
    const volume = Math.min(1, Math.max(0, value));
    howl?.volume(volume);
    howl?.mute(false);
    setState({ volume, muted: false });
    persist();
  },

  toggleMute(): void {
    const muted = !snapshot.muted;
    howl?.mute(muted);
    setState({ muted });
    persist();
  },

  toggleRepeat(): void {
    const order: RepeatMode[] = ["off", "all", "one"];
    const next = order[(order.indexOf(snapshot.repeat) + 1) % order.length] ?? "off";
    setState({ repeat: next });
    persist();
  },

  toggleShuffle(): void {
    setState({ shuffle: !snapshot.shuffle });
    persist();
  },

  /** "Add to queue" (FR-PLAY-05, FR-PLAY-17). */
  addToQueue(song: SongSummary): void {
    if (song.upcoming) return;
    applyQueue(addToEnd(queueState(), song));
    trackEvent("queue_add", { song: song.catalogueId, mode: "end" });
    persist();
  },

  /** Adds more songs to the end without counting each one as a queue add (a library "Play all"). */
  appendSongs(list: ReadonlyArray<SongSummary>): void {
    const known = new Set(snapshot.queue.map((song) => song.id));
    const fresh = list.filter((song) => !song.upcoming && !known.has(song.id));
    if (fresh.length === 0) return;
    applyQueue({ items: [...snapshot.queue, ...fresh], index: snapshot.index });
  },

  /** "Play next". */
  playNext(song: SongSummary): void {
    if (song.upcoming) return;
    applyQueue(insertNext(queueState(), song));
    trackEvent("queue_add", { song: song.catalogueId, mode: "next" });
    persist();
  },

  removeFromQueue(queuePosition: number): void {
    applyQueue(removeAt(queueState(), queuePosition));
  },

  playQueueItem(queuePosition: number): void {
    if (queuePosition === snapshot.index) {
      playerActions.toggle();
      return;
    }
    failStreak = 0;
    source = "queue";
    goTo(queuePosition);
  },
};

function restore(): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = storedSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return;
    const { song, position: savedPosition, volume, muted, repeat, shuffle } = parsed.data;
    // The last song is restored paused. Playback starts only after a tap (FR-PLAY-04, FR-PLAY-11).
    setState({
      queue: song ? [song] : [],
      index: song ? 0 : -1,
      duration: song?.lengthSeconds ?? 0,
      volume,
      muted,
      repeat,
      shuffle,
    });
    pendingStartAt = song ? savedPosition : null;
    setPosition(song ? savedPosition : 0);
  } catch {
    // Ignore damaged saved data.
  }
}

/** Called once from the page shell: restores the last session and binds the browser integrations. */
export function initPlayer(): void {
  if (initialised || typeof window === "undefined") return;
  initialised = true;
  restore();

  // FR-PLAY-14: the newer tab pauses the older one.
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel("db-player");
    channel.onmessage = (event: MessageEvent<{ type?: string; tab?: string }>) => {
      if (event.data?.type === "playing" && event.data.tab !== tabId && snapshot.playing) {
        playerActions.pause();
      }
    };
  }
  window.addEventListener("pagehide", persist);

  bindMediaSession({
    getSong: currentSong,
    getPosition: () => position,
    getDuration: () => snapshot.duration,
    isPlaying: () => snapshot.playing,
    actions: playerActions,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
}

export const playerStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: (): PlayerSnapshot => snapshot,
  getServerSnapshot: (): PlayerSnapshot => INITIAL,
  subscribeTime(listener: () => void): () => void {
    timeListeners.add(listener);
    return () => timeListeners.delete(listener);
  },
  getPosition: (): number => position,
};
