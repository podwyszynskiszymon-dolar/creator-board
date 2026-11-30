import { describe, expect, it } from "vitest";

import { positionAfterMove, positionBetween } from "@/lib/positions";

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
