import { describe, expect, it } from "vitest";
import { z } from "zod";

import { cardSearchSchema } from "@/lib/schemas/card-search";
import {
  createCardToolSchema,
  moveCardToolSchema,
  removeFromCardToolSchema,
  updateCardToolSchema,
} from "@/lib/schemas/mcp-cards";

const CARD = "11111111-1111-4111-8111-111111111111";
const COLUMN = "22222222-2222-4222-8222-222222222222";
const BOARD = "33333333-3333-4333-8333-333333333333";

describe("tool schemas convert to JSON Schema (as the MCP SDK does)", () => {
  it.each([
    ["search_cards", cardSearchSchema],
    ["create_card", createCardToolSchema],
    ["update_card", updateCardToolSchema],
    ["move_card", moveCardToolSchema],
    ["remove_from_card", removeFromCardToolSchema],
  ])("%s", (_name, schema) => {
    const json = z.toJSONSchema(schema, { io: "input" });
    expect(json.type).toBe("object");
    // Strict objects say so to Claude: no extra fields.
    expect(json.additionalProperties).toBe(false);
  });
});

describe("create_card", () => {
  it("needs only a title (inbox card)", () => {
    expect(createCardToolSchema.parse({ title: "  Boss fight  " })).toEqual({ title: "Boss fight" });
  });

  it("refuses an empty or overlong title and unknown fields", () => {
    expect(createCardToolSchema.safeParse({ title: " " }).success).toBe(false);
    expect(createCardToolSchema.safeParse({ title: "x".repeat(201) }).success).toBe(false);
    expect(createCardToolSchema.safeParse({ title: "A", userId: CARD }).success).toBe(false);
  });

  it("checks the estimate, date and tags", () => {
    expect(createCardToolSchema.safeParse({ title: "A", estimateMinutes: 0 }).success).toBe(false);
    expect(createCardToolSchema.safeParse({ title: "A", estimateMinutes: 59941 }).success).toBe(false);
    expect(createCardToolSchema.safeParse({ title: "A", dueDate: "tomorrow" }).success).toBe(false);
    expect(createCardToolSchema.safeParse({ title: "A", tagIds: [] }).success).toBe(false);
    expect(createCardToolSchema.parse({ title: "A", columnId: COLUMN, estimateMinutes: 90 }).estimateMinutes).toBe(90);
  });
});

describe("update_card", () => {
  it("needs at least one change", () => {
    expect(updateCardToolSchema.safeParse({ cardId: CARD }).success).toBe(false);
    expect(updateCardToolSchema.safeParse({ cardId: CARD, priority: "high" }).success).toBe(true);
  });

  it("turns an empty blocked reason into 'not blocked'", () => {
    expect(updateCardToolSchema.parse({ cardId: CARD, blockedReason: "  " }).blockedReason).toBeNull();
  });

  it("limits how many checklist items and links come in one call", () => {
    const items = Array.from({ length: 21 }, (_, i) => `step ${i}`);
    expect(updateCardToolSchema.safeParse({ cardId: CARD, addChecklistItems: items }).success).toBe(false);
    expect(updateCardToolSchema.safeParse({ cardId: CARD, addChecklistItems: ["", "b"] }).success).toBe(false);
    expect(updateCardToolSchema.safeParse({ cardId: CARD, addChecklistItems: ["a", "b"] }).success).toBe(true);
  });

  it("refuses unknown fields inside checklist updates", () => {
    expect(
      updateCardToolSchema.safeParse({ cardId: CARD, updateChecklistItems: [{ id: CARD, done: true, cardId: CARD }] })
        .success,
    ).toBe(false);
  });
});

describe("move_card", () => {
  it("needs exactly one destination", () => {
    expect(moveCardToolSchema.safeParse({ cardId: CARD }).success).toBe(false);
    expect(moveCardToolSchema.safeParse({ cardId: CARD, columnId: COLUMN, boardId: BOARD }).success).toBe(false);
    expect(moveCardToolSchema.parse({ cardId: CARD, columnId: COLUMN })).toEqual({
      cardId: CARD,
      columnId: COLUMN,
      position: "bottom",
    });
    expect(moveCardToolSchema.parse({ cardId: CARD, inbox: true, position: "top" }).position).toBe("top");
  });

  it("refuses inbox: false (use another destination instead)", () => {
    expect(moveCardToolSchema.safeParse({ cardId: CARD, inbox: false }).success).toBe(false);
  });
});

describe("remove_from_card", () => {
  it("needs something to remove, named by id and text", () => {
    expect(removeFromCardToolSchema.safeParse({ cardId: CARD }).success).toBe(false);
    expect(removeFromCardToolSchema.safeParse({ cardId: CARD, checklistItems: [{ id: CARD }] }).success).toBe(false);
    expect(
      removeFromCardToolSchema.safeParse({ cardId: CARD, checklistItems: [{ id: CARD, text: "Old step" }] }).success,
    ).toBe(true);
  });
});
