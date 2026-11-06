import { describe, expect, it } from "vitest";
import { PeakAccumulator } from "./peaks";

function pcm(samples: number[]): Uint8Array {
  const buffer = new Uint8Array(samples.length * 2);
  samples.forEach((sample, index) => {
    const value = sample < 0 ? sample + 0x10000 : sample;
    buffer[index * 2] = value & 0xff;
    buffer[index * 2 + 1] = (value >> 8) & 0xff;
  });
  return buffer;
}

describe("PeakAccumulator", () => {
  it("normalises peaks per bucket to 0..1", () => {
    const acc = new PeakAccumulator(8, 4);
    acc.push(pcm([0, 100, 200, -400, 8000, 0, -16000, 16000]));
    const peaks = acc.result();
    expect(peaks).toHaveLength(4);
    expect(peaks[3]).toBe(1);
    expect(peaks[0]).toBeCloseTo(100 / 16000, 2);
  });

  it("handles chunks that split a 16-bit sample", () => {
    const whole = pcm([1000, -2000, 3000, -4000]);
    const a = new PeakAccumulator(4, 2);
    a.push(whole);
    const b = new PeakAccumulator(4, 2);
    b.push(whole.slice(0, 3));
    b.push(whole.slice(3));
    expect(b.result()).toEqual(a.result());
  });
});
