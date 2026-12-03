import { describe, expect, it } from "vitest";

import { columnOf, doneColumnId, layoutOf, moveCardInLayout } from "@/lib/board-layout";

const start = { todo: ["a", "b", "c"], doing: ["d"], done: [] as string[] };

describe("layoutOf", () => {
  it("groups cards by column in order and keeps empty columns", () => {
    const layout = layoutOf(
      ["todo", "done"],
      [
        { id: "a", columnId: "todo" },
        { id: "b", columnId: "todo" },
        { id: "x", columnId: null },
        { id: "y", columnId: "deleted-column" },
      ],
    );
    expect(layout).toEqual({ todo: ["a", "b"], done: [] });
  });
});

describe("doneColumnId", () => {
  it("is the last column", () => {
    expect(doneColumnId(["idea", "doing", "done"])).toBe("done");
  });
  it("is undefined for a board without columns", () => {
    expect(doneColumnId([])).toBeUndefined();
  });
});

describe("columnOf", () => {
  it("finds the card's column", () => {
    expect(columnOf(start, "d")).toBe("doing");
    expect(columnOf(start, "zzz")).toBeUndefined();
  });
});

describe("moveCardInLayout", () => {
  it("moves down within a column", () => {
    expect(moveCardInLayout(start, "a", "todo", 2).todo).toEqual(["b", "c", "a"]);
  });

  it("moves up within a column", () => {
    expect(moveCardInLayout(start, "c", "todo", 0).todo).toEqual(["c", "a", "b"]);
  });

  it("moves to another column at a place", () => {
    const next = moveCardInLayout(start, "b", "doing", 0);
    expect(next.todo).toEqual(["a", "c"]);
    expect(next.doing).toEqual(["b", "d"]);
  });

  it("moves into an empty column, and clamps a too-large index to the end", () => {
    expect(moveCardInLayout(start, "a", "done", 99).done).toEqual(["a"]);
  });

  it("does not change the original layout", () => {
    moveCardInLayout(start, "a", "doing", 0);
    expect(start.todo).toEqual(["a", "b", "c"]);
  });

  it("ignores unknown cards and columns", () => {
    expect(moveCardInLayout(start, "zzz", "todo", 0)).toBe(start);
    expect(moveCardInLayout(start, "a", "nope", 0)).toBe(start);
  });
});
