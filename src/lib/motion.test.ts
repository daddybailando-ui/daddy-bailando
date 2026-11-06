import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DURATION, STAGGER_MAX_STEPS, STAGGER_STEP, staggerDelay } from "./motion";

describe("motion settings", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const token = (name: string) => {
    const match = new RegExp(`--dur-${name}:\\s*(\\d+)ms`).exec(css);
    if (!match) throw new Error(`token --dur-${name} not found`);
    return Number(match[1]) / 1000;
  };

  it("uses the same durations as the design tokens", () => {
    expect(DURATION.fast).toBe(token("fast"));
    expect(DURATION.base).toBe(token("base"));
    expect(DURATION.slow).toBe(token("slow"));
    expect(DURATION.hero).toBe(token("hero"));
  });

  it("keeps the stagger short and repeating", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(STAGGER_MAX_STEPS)).toBeCloseTo(STAGGER_STEP * STAGGER_MAX_STEPS);
    expect(staggerDelay(STAGGER_MAX_STEPS + 1)).toBe(0);
    expect(STAGGER_STEP * STAGGER_MAX_STEPS).toBeLessThanOrEqual(0.3);
  });
});
