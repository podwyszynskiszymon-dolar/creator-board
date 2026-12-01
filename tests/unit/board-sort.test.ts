import { describe, expect, it } from "vitest";

import { DEFAULT_SORT, nextSort, parseBoardSort, sortCards, withSort } from "@/lib/board-sort";

const COLUMNS = ["idea", "todo", "done"];
const base = { priority: "none" as const, dueDate: null, estimateMinutes: null, checklistDone: 0, checklistTotal: 0 };
// Board order: idea (A, B), then todo (C), then done (D).
const cards = [
  { ...base, title: "banana", columnId: "todo", priority: "high" as const, dueDate: "2026-12-05", estimateMinutes: 90 },
  { ...base, title: "Apple", columnId: "idea", checklistDone: 1, checklistTotal: 2 },
  { ...base, title: "cherry", columnId: "idea", priority: "low" as const, dueDate: "2026-12-01", checklistDone: 2, checklistTotal: 2 },
  { ...base, title: "date", columnId: "done", estimateMinutes: 30 },
];
const titles = (list: { title: string }[]) => list.map((card) => card.title);

describe("parseBoardSort / withSort", () => {
  it("reads a known sort and falls back to board order otherwise", () => {
    expect(parseBoardSort(new URLSearchParams("sort=due&dir=desc"))).toEqual({ key: "due", dir: "desc" });
    expect(parseBoardSort(new URLSearchParams("sort=due"))).toEqual({ key: "due", dir: "asc" });
    expect(parseBoardSort(new URLSearchParams("sort=hack&dir=desc"))).toEqual(DEFAULT_SORT);
  });

  it("writes the sort, and removes it for board order", () => {
    expect(withSort(new URLSearchParams("q=x"), { key: "title", dir: "desc" }).toString()).toBe("q=x&sort=title&dir=desc");
    expect(withSort(new URLSearchParams("q=x&sort=title&dir=desc"), DEFAULT_SORT).toString()).toBe("q=x");
  });
});

describe("nextSort", () => {
  it("goes ascending, descending, then back to board order", () => {
    const first = nextSort(DEFAULT_SORT, "title");
    expect(first).toEqual({ key: "title", dir: "asc" });
    const second = nextSort(first, "title");
    expect(second).toEqual({ key: "title", dir: "desc" });
    expect(nextSort(second, "title")).toEqual(DEFAULT_SORT);
    expect(nextSort(second, "due")).toEqual({ key: "due", dir: "asc" });
  });
});

describe("sortCards", () => {
  it("board order = column order, then the order within the column", () => {
    expect(titles(sortCards(cards, DEFAULT_SORT, COLUMNS))).toEqual(["Apple", "cherry", "banana", "date"]);
  });

  it("sorts titles without caring about upper/lower case", () => {
    expect(titles(sortCards(cards, { key: "title", dir: "asc" }, COLUMNS))).toEqual(["Apple", "banana", "cherry", "date"]);
    expect(titles(sortCards(cards, { key: "title", dir: "desc" }, COLUMNS))).toEqual(["date", "cherry", "banana", "Apple"]);
  });

  it("sorts priority from none to high (and back)", () => {
    expect(titles(sortCards(cards, { key: "priority", dir: "desc" }, COLUMNS))).toEqual(["banana", "cherry", "Apple", "date"]);
  });

  it("puts cards without a due date last in both directions", () => {
    expect(titles(sortCards(cards, { key: "due", dir: "asc" }, COLUMNS))).toEqual(["cherry", "banana", "Apple", "date"]);
    expect(titles(sortCards(cards, { key: "due", dir: "desc" }, COLUMNS))).toEqual(["banana", "cherry", "Apple", "date"]);
  });

  it("sorts by estimate, cards without one last in both directions", () => {
    expect(titles(sortCards(cards, { key: "estimate", dir: "asc" }, COLUMNS))).toEqual(["date", "banana", "Apple", "cherry"]);
    expect(titles(sortCards(cards, { key: "estimate", dir: "desc" }, COLUMNS))).toEqual(["banana", "date", "Apple", "cherry"]);
  });

  it("sorts by checklist progress, cards without a checklist last", () => {
    expect(titles(sortCards(cards, { key: "checklist", dir: "desc" }, COLUMNS))).toEqual(["cherry", "Apple", "banana", "date"]);
  });

  it("does not change the original list", () => {
    sortCards(cards, { key: "title", dir: "asc" }, COLUMNS);
    expect(cards[0]?.title).toBe("banana");
  });
});
