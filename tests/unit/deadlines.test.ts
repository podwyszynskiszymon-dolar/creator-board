import { describe, expect, it } from "vitest";

import { splitDeadlines } from "@/lib/deadlines";

const TODAY = "2026-12-02";
const card = (title: string, dueDate: string) => ({ title, dueDate });

describe("splitDeadlines", () => {
  it("puts cards due before today in overdue, today to two days ahead in soon, later ones nowhere", () => {
    const result = splitDeadlines(
      [
        card("in 3 days", "2026-12-05"),
        card("today", "2026-12-02"),
        card("yesterday", "2026-12-01"),
        card("in 2 days", "2026-12-04"),
      ],
      TODAY,
    );
    expect(result.overdue.map((c) => c.title)).toEqual(["yesterday"]);
    expect(result.soon.map((c) => c.title)).toEqual(["today", "in 2 days"]);
  });

  it("sorts each group earliest first", () => {
    const result = splitDeadlines(
      [card("b", "2026-11-30"), card("a", "2026-11-20"), card("d", "2026-12-03"), card("c", "2026-12-02")],
      TODAY,
    );
    expect(result.overdue.map((c) => c.title)).toEqual(["a", "b"]);
    expect(result.soon.map((c) => c.title)).toEqual(["c", "d"]);
  });

  it("depends on the viewer's today (a card due on the 3rd is soon on the 2nd, overdue on the 4th)", () => {
    expect(splitDeadlines([card("x", "2026-12-03")], "2026-12-04").overdue).toHaveLength(1);
    expect(splitDeadlines([card("x", "2026-12-03")], "2026-12-02").soon).toHaveLength(1);
  });

  it("handles no cards", () => {
    expect(splitDeadlines([], TODAY)).toEqual({ overdue: [], soon: [] });
  });
});
