/**
 * Waveform peaks (FR-PLAY-08): created once at upload so the browser never decodes audio.
 * Input is mono signed 16-bit PCM. Output is `bucketCount` values between 0 and 1.
 */
export class PeakAccumulator {
  private readonly peaks: Float32Array;
  private readonly samplesPerBucket: number;
  private seen = 0;

  constructor(
    totalSamples: number,
    private readonly bucketCount = 1000,
  ) {
    this.peaks = new Float32Array(bucketCount);
    this.samplesPerBucket = Math.max(1, Math.ceil(totalSamples / bucketCount));
  }

  /** Feeds a chunk of little-endian 16-bit samples. Chunks may split a sample in two bytes. */
  private carry: number | null = null;

  push(chunk: Uint8Array): void {
    let offset = 0;
    if (this.carry !== null && chunk.length > 0) {
      const low = this.carry;
      const high = chunk[0] ?? 0;
      this.addSample(toSigned16(low | (high << 8)));
      this.carry = null;
      offset = 1;
    }
    for (; offset + 1 < chunk.length; offset += 2) {
      this.addSample(toSigned16((chunk[offset] ?? 0) | ((chunk[offset + 1] ?? 0) << 8)));
    }
    if (offset < chunk.length) this.carry = chunk[offset] ?? 0;
  }

  private addSample(value: number): void {
    const bucket = Math.min(this.bucketCount - 1, Math.floor(this.seen / this.samplesPerBucket));
    const amplitude = Math.abs(value) / 32768;
    if (amplitude > (this.peaks[bucket] ?? 0)) this.peaks[bucket] = amplitude;
    this.seen += 1;
  }

  result(): number[] {
    const max = this.peaks.reduce((a, b) => Math.max(a, b), 0);
    const scale = max > 0 ? 1 / max : 1;
    return Array.from(this.peaks, (value) => Math.round(Math.min(1, value * scale) * 1000) / 1000);
  }
}

function toSigned16(value: number): number {
  return value >= 0x8000 ? value - 0x10000 : value;
}
