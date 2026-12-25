import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HEIST_DURATION_MS, nextHeistPhase } from "./new-year/heist";
import { createFlake, flakeCount, moveFlake } from "./new-year/snow";
import { parseHolidayArg, withActiveHoliday } from "./toggle";

const config = readFileSync(new URL("./config.ts", import.meta.url), "utf8");

describe("holiday switch", () => {
  it("turns the real config off and back on", () => {
    const off = withActiveHoliday(config, null);
    expect(off).toContain("ACTIVE_HOLIDAY: HolidayId | null = null;");
    expect(withActiveHoliday(off, "new-year")).toContain('ACTIVE_HOLIDAY: HolidayId | null = "new-year";');
  });

  it("leaves the rest of the config untouched", () => {
    const on = withActiveHoliday(config, "new-year");
    expect(withActiveHoliday(withActiveHoliday(on, null), "new-year")).toBe(on);
  });

  it("refuses to write when the config line is missing", () => {
    expect(() => withActiveHoliday("// пусто", null)).toThrow();
  });

  it("tells off, a known holiday and a typo apart", () => {
    expect(parseHolidayArg("off")).toBeNull();
    expect(parseHolidayArg("new-year")).toBe("new-year");
    expect(parseHolidayArg("newyear")).toBeUndefined();
  });
});

describe("logo heist", () => {
  it("goes logo, thief, Santa and back to the logo", () => {
    expect(nextHeistPhase("idle")).toBe("stolen");
    expect(nextHeistPhase("stolen")).toBe("rescue");
    expect(nextHeistPhase("rescue")).toBe("idle");
  });

  it("steals the logo every 2 minutes and keeps it for 10 seconds", () => {
    expect(HEIST_DURATION_MS.idle).toBe(2 * 60 * 1000);
    expect(HEIST_DURATION_MS.stolen).toBe(10 * 1000);
  });
});

describe("snowfall", () => {
  it("falls down and starts again from the top", () => {
    const flake = { ...createFlake(800, 300, () => 0.5), y: 100 };
    expect(moveFlake(flake, 0.1, 800, 300).y).toBeGreaterThan(100);
    expect(moveFlake({ ...flake, y: 320 }, 0.1, 800, 300).y).toBeLessThan(0);
  });

  it("keeps the number of flakes reasonable on any banner size", () => {
    expect(flakeCount(340, 250)).toBeGreaterThanOrEqual(45);
    expect(flakeCount(4000, 1200)).toBeLessThanOrEqual(240);
  });
});
