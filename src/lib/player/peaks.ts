/** Waveform helpers. The browser never decodes audio (FR-PLAY-08); peaks come from the server. */

/** Reduces (or stretches) a peak list to exactly `bars` values between 0 and 1. */
export function resamplePeaks(peaks: ReadonlyArray<number>, bars: number): number[] {
  if (bars <= 0) return [];
  if (peaks.length === 0) return Array.from({ length: bars }, () => 0);
  return Array.from({ length: bars }, (_, bar) => {
    const from = Math.floor((bar / bars) * peaks.length);
    const to = Math.max(from + 1, Math.floor(((bar + 1) / bars) * peaks.length));
    let max = 0;
    for (let i = from; i < to && i < peaks.length; i += 1) max = Math.max(max, peaks[i] ?? 0);
    return Math.min(1, Math.max(0, max));
  });
}

/** Checks the shape the worker writes: `{ version, length, peaks: number[] }`. */
export function parsePeaksFile(value: unknown): number[] | null {
  if (typeof value !== "object" || value === null) return null;
  const peaks = (value as { peaks?: unknown }).peaks;
  if (!Array.isArray(peaks) || peaks.length === 0 || peaks.length > 20000) return null;
  const clean = peaks.map((entry) => (typeof entry === "number" && Number.isFinite(entry) ? entry : 0));
  return clean.map((entry) => Math.min(1, Math.max(0, entry)));
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable pseudo-random waveform for sample songs, so the interface can be built before real audio. */
export function samplePeaks(seed: string, count = 400): number[] {
  let state = hash(seed) || 1;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
  let level = 0.5;
  return Array.from({ length: count }, (_, i) => {
    level = Math.min(1, Math.max(0.12, level + (next() - 0.5) * 0.35));
    const envelope = Math.min(1, i / 12, (count - i) / 12);
    return Math.round(level * envelope * 1000) / 1000;
  });
}
