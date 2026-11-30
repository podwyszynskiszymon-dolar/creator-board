import { describe, expect, it } from "vitest";

import { positionAfterMove, positionBetween, positionForIndex, tooCloseToInsert } from "@/lib/positions";

describe("positionForIndex", () => {
  // The other items (the dragged one is already removed).
  const others = [1000, 2000, 3000];

  it("places the item between its new neighbours", () => {
    expect(positionForIndex(others, 0)).toBe(0); // first
    expect(positionForIndex(others, 1)).toBe(1500);
    expect(positionForIndex(others, 3)).toBe(4000); // last
  });

  it("clamps out-of-range indexes and handles an empty list", () => {
    expect(positionForIndex(others, 99)).toBe(4000);
    expect(positionForIndex([], 0)).toBe(1000);
  });
});

describe("positionBetween", () => {
  it("handles empty lists, both edges and the middle", () => {
    expect(positionBetween(undefined, undefined)).toBe(1000);
    expect(positionBetween(undefined, 1000)).toBe(0);
    expect(positionBetween(3000, undefined)).toBe(4000);
    expect(positionBetween(1000, 2000)).toBe(1500);
  });
});

describe("positionAfterMove", () => {
  const list = [1000, 2000, 3000, 4000];

  it("moves up between the two items above", () => {
    expect(positionAfterMove(list, 2, "up")).toBe(1500); // between 1000 and 2000
    expect(positionAfterMove(list, 1, "up")).toBe(0); // becomes first
  });

  it("moves down between the two items below", () => {
    expect(positionAfterMove(list, 1, "down")).toBe(3500); // between 3000 and 4000
    expect(positionAfterMove(list, 2, "down")).toBe(5000); // becomes last
  });

  it("returns null at the edges", () => {
    expect(positionAfterMove(list, 0, "up")).toBeNull();
    expect(positionAfterMove(list, 3, "down")).toBeNull();
  });
});

describe("tooCloseToInsert", () => {
  it("is false for normal gaps and at the ends of the list", () => {
    expect(tooCloseToInsert([1000, 2000], 1)).toBe(false);
    expect(tooCloseToInsert([1000, 1000.0000001], 0)).toBe(false);
    expect(tooCloseToInsert([1000, 1000.0000001], 2)).toBe(false);
    expect(tooCloseToInsert([], 0)).toBe(false);
  });

  it("is true when the neighbours are almost equal", () => {
    expect(tooCloseToInsert([1000, 1000.0000001], 1)).toBe(true);
    expect(tooCloseToInsert([5, 5], 1)).toBe(true);
  });
});
