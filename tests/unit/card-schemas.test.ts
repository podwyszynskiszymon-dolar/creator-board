import { describe, expect, it } from "vitest";

import { blockedReasonSchema, createCardSchema, dueDateSchema, moveCardSchema, updateCardSchema } from "@/lib/schemas/cards";

const boardId = "7d4e5f6a-8b90-4e8a-9c21-3f2a9c1e5b7d";
const columnId = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";

describe("createCardSchema", () => {
  it("accepts a card on a board or in the inbox", () => {
    expect(createCardSchema.safeParse({ boardId, columnId, title: "Boss fight" }).success).toBe(true);
    expect(createCardSchema.safeParse({ boardId: null, columnId: null, title: "Idea" }).success).toBe(true);
  });

  it("refuses a board without a column and an empty title", () => {
    expect(createCardSchema.safeParse({ boardId, columnId: null, title: "x" }).success).toBe(false);
    expect(createCardSchema.safeParse({ boardId, columnId, title: "   " }).success).toBe(false);
  });
});

describe("card fields", () => {
  it("only accepts real calendar dates or null", () => {
    expect(dueDateSchema.safeParse("2026-12-24").success).toBe(true);
    expect(dueDateSchema.safeParse(null).success).toBe(true);
    expect(dueDateSchema.safeParse("2026-13-01").success).toBe(false);
    expect(dueDateSchema.safeParse("tomorrow").success).toBe(false);
  });

  it("treats an empty blocked reason as not blocked", () => {
    expect(blockedReasonSchema.parse("   ")).toBeNull();
    expect(blockedReasonSchema.parse(" waiting for art ")).toBe("waiting for art");
  });

  it("rejects unknown priorities and over-long descriptions", () => {
    const id = boardId;
    expect(updateCardSchema.safeParse({ id, priority: "urgent" }).success).toBe(false);
    expect(updateCardSchema.safeParse({ id, description: "x".repeat(10_001) }).success).toBe(false);
  });
});

describe("moveCardSchema", () => {
  it("needs both board and column, or neither (inbox)", () => {
    const id = boardId;
    expect(moveCardSchema.safeParse({ id, boardId, columnId, toIndex: 0 }).success).toBe(true);
    expect(moveCardSchema.safeParse({ id, boardId: null, columnId: null, toIndex: 0 }).success).toBe(true);
    expect(moveCardSchema.safeParse({ id, boardId, columnId: null, toIndex: 0 }).success).toBe(false);
  });
});
