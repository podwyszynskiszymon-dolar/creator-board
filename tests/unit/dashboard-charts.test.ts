import { describe, expect, it } from "vitest";

import { addDays, doneVsOpen, dueThisWeek } from "@/lib/dashboard-charts";

describe("doneVsOpen", () => {
  it("counts each board's last column as done and the rest as open", () => {
    const boards = [
      { columns: [{ cardCount: 2 }, { cardCount: 3 }, { cardCount: 4 }] },
      { columns: [{ cardCount: 1 }, { cardCount: 0 }] },
      { columns: [] },
    ];
    expect(doneVsOpen(boards)).toEqual({ done: 4, open: 6 });
  });

  it("is zero for no boards", () => {
    expect(doneVsOpen([])).toEqual({ done: 0, open: 0 });
  });
});

describe("dueThisWeek", () => {
  it("puts overdue first, then today and the next 6 days, ignoring later dates", () => {
    const bars = dueThisWeek(["2026-12-01", "2026-12-06", "2026-12-07", "2026-12-07", "2026-12-13", "2026-12-14"], "2026-12-07");
    expect(bars).toEqual([
      { key: "overdue", count: 2 },
      { key: "day", date: "2026-12-07", count: 2 },
      { key: "day", date: "2026-12-08", count: 0 },
      { key: "day", date: "2026-12-09", count: 0 },
      { key: "day", date: "2026-12-10", count: 0 },
      { key: "day", date: "2026-12-11", count: 0 },
      { key: "day", date: "2026-12-12", count: 0 },
      { key: "day", date: "2026-12-13", count: 1 },
    ]);
  });

  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dueThisWeek(["2027-01-02"], "2026-12-30").find((bar) => bar.key === "day" && bar.date === "2027-01-02")).toEqual({
      key: "day",
      date: "2027-01-02",
      count: 1,
    });
  });
});
