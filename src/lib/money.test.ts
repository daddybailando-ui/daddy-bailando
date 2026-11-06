import { describe, expect, it } from "vitest";
import { formatDuration, formatMoney, yearlySavingPercent } from "./money";

describe("money helpers", () => {
  it("formats euro cents", () => {
    expect(formatMoney(149, "en")).toBe("€1.49");
  });

  it("calculates the yearly saving from the two prices, never typed in", () => {
    expect(yearlySavingPercent(500, 5000)).toBe(17);
    expect(yearlySavingPercent(500, 6000)).toBe(0);
    expect(yearlySavingPercent(0, 0)).toBe(0);
  });

  it("formats durations as m:ss", () => {
    expect(formatDuration(200)).toBe("3:20");
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(-4)).toBe("0:00");
  });
});
