import { describe, expect, it } from "vitest";

import { addDays, MAX_TIMELINE_WEEKS, mondayOf, timelineDays } from "@/lib/timeline";

describe("timeline dates", () => {
  it("finds the Monday of any day", () => {
    expect(mondayOf("2026-12-02")).toBe("2026-11-30"); // Wednesday
    expect(mondayOf("2026-11-30")).toBe("2026-11-30"); // Monday itself
    expect(mondayOf("2026-12-06")).toBe("2026-11-30"); // Sunday
  });

  it("adds days across months", () => {
    expect(addDays("2026-11-30", 2)).toBe("2026-12-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("shows at least 3 whole weeks from this week", () => {
    const days = timelineDays([], "2026-12-02");
    expect(days[0]).toBe("2026-11-30");
    expect(days).toHaveLength(21);
  });

  it("starts at an overdue card's week and ends at the latest card's week", () => {
    const days = timelineDays(["2026-11-20", "2026-12-24"], "2026-12-02");
    expect(days[0]).toBe("2026-11-16");
    expect(days.at(-1)).toBe("2026-12-27");
  });

  it("never shows more than the maximum", () => {
    const days = timelineDays(["2027-06-01"], "2026-12-02");
    expect(days).toHaveLength(MAX_TIMELINE_WEEKS * 7);
  });
});
