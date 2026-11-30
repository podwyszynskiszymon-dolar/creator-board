import { describe, expect, it } from "vitest";

import {
  containsPattern,
  isFiltering,
  matchesFilters,
  NO_FILTERS,
  parseBoardFilters,
  toSearchParams,
  withFilters,
  type BoardFilters,
} from "@/lib/board-filters";

const TAG_A = "11111111-1111-4111-8111-111111111111";
const TAG_B = "22222222-2222-4222-8222-222222222222";
const TODAY = "2026-12-10";

const card = {
  id: "c1",
  priority: "high" as const,
  tagIds: [TAG_A],
  blocked: false,
  dueDate: "2026-12-11" as string | null,
};
const filters = (changes: Partial<BoardFilters>): BoardFilters => ({ ...NO_FILTERS, ...changes });

describe("parseBoardFilters", () => {
  it("reads every filter from the address", () => {
    const parsed = parseBoardFilters(
      new URLSearchParams(`q=  boss fight &priority=high,low&tag=${TAG_A}&blocked=1&due=overdue,none`),
    );
    expect(parsed).toEqual({
      q: "boss fight",
      priorities: ["high", "low"],
      tagIds: [TAG_A],
      blocked: true,
      due: ["overdue", "none"],
    });
  });

  it("ignores broken or unknown values instead of failing", () => {
    const parsed = parseBoardFilters(new URLSearchParams("priority=urgent,high,high&tag=not-an-id&blocked=yes&due=someday"));
    expect(parsed).toEqual(filters({ priorities: ["high"] }));
  });

  it("limits the search text to 100 characters", () => {
    expect(parseBoardFilters(new URLSearchParams(`q=${"x".repeat(500)}`)).q).toHaveLength(100);
  });
});

describe("toSearchParams / withFilters", () => {
  it("keeps the first value of a repeated key", () => {
    expect(toSearchParams({ q: ["a", "b"], card: "x", nothing: undefined }).toString()).toBe("q=a&card=x");
  });

  it("writes filters and leaves other keys (like ?card=) alone", () => {
    const next = withFilters(new URLSearchParams("card=abc&q=old"), filters({ priorities: ["low"], blocked: true }));
    expect(next.get("card")).toBe("abc");
    expect(next.get("q")).toBeNull();
    expect(next.get("priority")).toBe("low");
    expect(next.get("blocked")).toBe("1");
  });
});

describe("isFiltering", () => {
  it("is false with no filters and true with any", () => {
    expect(isFiltering(NO_FILTERS)).toBe(false);
    expect(isFiltering(filters({ blocked: true }))).toBe(true);
    expect(isFiltering(filters({ q: "x" }))).toBe(true);
  });
});

describe("matchesFilters", () => {
  it("matches everything when nothing is filtered", () => {
    expect(matchesFilters(card, NO_FILTERS, null, TODAY)).toBe(true);
  });

  it("uses the server's text matches", () => {
    expect(matchesFilters(card, filters({ q: "x" }), new Set(["c1"]), TODAY)).toBe(true);
    expect(matchesFilters(card, filters({ q: "x" }), new Set(["other"]), TODAY)).toBe(false);
  });

  it("ORs values of one kind (priority, tags)", () => {
    expect(matchesFilters(card, filters({ priorities: ["low", "high"] }), null, TODAY)).toBe(true);
    expect(matchesFilters(card, filters({ priorities: ["low"] }), null, TODAY)).toBe(false);
    expect(matchesFilters(card, filters({ tagIds: [TAG_B, TAG_A] }), null, TODAY)).toBe(true);
    expect(matchesFilters(card, filters({ tagIds: [TAG_B] }), null, TODAY)).toBe(false);
  });

  it("ANDs different kinds", () => {
    expect(matchesFilters(card, filters({ priorities: ["high"], blocked: true }), null, TODAY)).toBe(false);
  });

  it("filters by due date like the due-date chip", () => {
    expect(matchesFilters(card, filters({ due: ["soon"] }), null, TODAY)).toBe(true);
    expect(matchesFilters(card, filters({ due: ["overdue"] }), null, TODAY)).toBe(false);
    expect(matchesFilters({ ...card, dueDate: "2026-12-09" }, filters({ due: ["overdue"] }), null, TODAY)).toBe(true);
    expect(matchesFilters({ ...card, dueDate: null }, filters({ due: ["none"] }), null, TODAY)).toBe(true);
    // A date far away is neither overdue, soon nor "no date".
    expect(matchesFilters({ ...card, dueDate: "2027-01-01" }, filters({ due: ["overdue", "soon", "none"] }), null, TODAY)).toBe(false);
  });

  it("waits with the due filter until the browser knows today's date", () => {
    expect(matchesFilters({ ...card, dueDate: null }, filters({ due: ["overdue"] }), null, null)).toBe(true);
  });
});

describe("containsPattern", () => {
  it("wraps the text and escapes LIKE wildcards", () => {
    expect(containsPattern("boss")).toBe("%boss%");
    // Input: 100%_done\   Expected pattern: %100\%\_done\\%
    expect(containsPattern("100%_done\\")).toBe("%100\\%\\_done\\\\%");
  });
});
