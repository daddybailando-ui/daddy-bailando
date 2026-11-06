/**
 * Placeholder audio for sample songs (PRD section 18): a short synthesised melody, so the player
 * can be tested before real files exist. 16-bit mono PCM WAV, generated once per song and cached.
 */
const SAMPLE_RATE = 11025;
export const SAMPLE_SECONDS = 30;

const SAMPLE_ID = /^(sample|gen)-\d{1,4}$/;

export function isSampleSongId(id: string): boolean {
  return SAMPLE_ID.test(id);
}

const cache = new Map<string, Uint8Array>();

// A minor pentatonic, in Hz. Each sample song starts on a different step.
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];

export function buildSampleWav(songId: string): Uint8Array {
  const cached = cache.get(songId);
  if (cached) return cached;

  const offset = Number(songId.replace(/\D/g, "")) % SCALE.length;
  const total = SAMPLE_RATE * SAMPLE_SECONDS;
  const data = new Int16Array(total);
  const noteLength = Math.floor(SAMPLE_RATE * 0.25);
  for (let i = 0; i < total; i += 1) {
    const note = Math.floor(i / noteLength);
    const step = (note * 3 + (note % 4 === 3 ? 2 : 0) + offset) % SCALE.length;
    const frequency = SCALE[step] ?? 220;
    const t = (i % noteLength) / noteLength;
    const envelope = Math.min(1, t * 20) * Math.pow(1 - t, 1.4);
    const fade = Math.min(1, i / 400, (total - i) / 400);
    const sample = Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE) * 0.5 * envelope * fade;
    data[i] = Math.round(sample * 0.6 * 32767);
  }

  const bytes = new Uint8Array(44 + data.length * 2);
  const view = new DataView(bytes.buffer);
  const write = (position: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(position + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + data.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i += 1) view.setInt16(44 + i * 2, data[i] ?? 0, true);

  cache.set(songId, bytes);
  return bytes;
}
