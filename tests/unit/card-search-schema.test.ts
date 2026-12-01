import { describe, expect, it } from "vitest";

import { cardSearchSchema } from "@/lib/schemas/card-search";

const BOARD = "11111111-1111-4111-8111-111111111111";

describe("cardSearchSchema (search_cards input)", () => {
  it("accepts no filters and fills in the default limit", () => {
    expect(cardSearchSchema.parse({})).toEqual({ limit: 25 });
  });

  it("accepts a board id or the word inbox", () => {
    expect(cardSearchSchema.parse({ boardId: BOARD }).boardId).toBe(BOARD);
    expect(cardSearchSchema.parse({ boardId: "inbox" }).boardId).toBe("inbox");
    expect(cardSearchSchema.safeParse({ boardId: "Game" }).success).toBe(false); // names are not ids
  });

  it("trims the text and refuses empty or overlong text", () => {
    expect(cardSearchSchema.parse({ text: "  boss  " }).text).toBe("boss");
    expect(cardSearchSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(cardSearchSchema.safeParse({ text: "x".repeat(101) }).success).toBe(false);
  });

  it("refuses unknown fields (e.g. an attempt to pass raw SQL or another user)", () => {
    expect(cardSearchSchema.safeParse({ sql: "select 1" }).success).toBe(false);
    expect(cardSearchSchema.safeParse({ userId: BOARD }).success).toBe(false);
  });

  it("keeps the limit between 1 and 50", () => {
    expect(cardSearchSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(cardSearchSchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(cardSearchSchema.safeParse({ limit: 2.5 }).success).toBe(false);
    expect(cardSearchSchema.parse({ limit: 50 }).limit).toBe(50);
  });

  it("checks priorities, due values and tag ids", () => {
    expect(cardSearchSchema.safeParse({ priorities: ["urgent"] }).success).toBe(false);
    expect(cardSearchSchema.safeParse({ priorities: [] }).success).toBe(false);
    expect(cardSearchSchema.safeParse({ due: "tomorrow" }).success).toBe(false);
    expect(cardSearchSchema.safeParse({ tagIds: ["not-an-id"] }).success).toBe(false);
    expect(cardSearchSchema.parse({ priorities: ["high"], due: "overdue", blocked: true }).due).toBe("overdue");
  });
});
