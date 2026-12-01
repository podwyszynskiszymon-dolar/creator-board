import { describe, expect, it } from "vitest";

import { formatEstimate, parseEstimate, totalEstimate } from "@/lib/estimate";

describe("parseEstimate", () => {
  it("reads hours, minutes and both together", () => {
    expect(parseEstimate("2h")).toEqual({ ok: true, minutes: 120 });
    expect(parseEstimate("45m")).toEqual({ ok: true, minutes: 45 });
    expect(parseEstimate("1h 30m")).toEqual({ ok: true, minutes: 90 });
    expect(parseEstimate("1h30m")).toEqual({ ok: true, minutes: 90 });
  });

  it("accepts longer unit words, spaces, capitals and decimal hours", () => {
    expect(parseEstimate("  2 Hours ")).toEqual({ ok: true, minutes: 120 });
    expect(parseEstimate("45 min")).toEqual({ ok: true, minutes: 45 });
    expect(parseEstimate("1.5h")).toEqual({ ok: true, minutes: 90 });
    expect(parseEstimate("1,5h")).toEqual({ ok: true, minutes: 90 });
  });

  it("treats an empty box as no estimate", () => {
    expect(parseEstimate("")).toEqual({ ok: true, minutes: null });
    expect(parseEstimate("   ")).toEqual({ ok: true, minutes: null });
  });

  it("refuses a number without a unit and other text", () => {
    for (const text of ["2", "abc", "h", "1h 30", "-1h", "1d"]) {
      expect(parseEstimate(text).ok, text).toBe(false);
    }
  });

  it("keeps to 1 minute .. 999 hours", () => {
    expect(parseEstimate("0m").ok).toBe(false);
    expect(parseEstimate("999h")).toEqual({ ok: true, minutes: 59940 });
    expect(parseEstimate("999h 1m").ok).toBe(false);
  });
});

describe("formatEstimate", () => {
  it("shows hours and minutes without zero parts", () => {
    expect(formatEstimate(45)).toBe("45m");
    expect(formatEstimate(120)).toBe("2h");
    expect(formatEstimate(90)).toBe("1h 30m");
  });

  it("round-trips with parseEstimate", () => {
    for (const minutes of [1, 59, 60, 61, 135, 59940]) {
      expect(parseEstimate(formatEstimate(minutes))).toEqual({ ok: true, minutes });
    }
  });
});

describe("totalEstimate", () => {
  it("adds the set estimates and ignores empty ones", () => {
    expect(totalEstimate([{ estimateMinutes: 30 }, { estimateMinutes: null }, { estimateMinutes: 90 }])).toBe(120);
    expect(totalEstimate([{ estimateMinutes: null }])).toBeNull();
    expect(totalEstimate([])).toBeNull();
  });
});
