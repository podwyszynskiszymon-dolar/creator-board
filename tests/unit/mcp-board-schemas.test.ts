import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createBoardToolSchema,
  createColumnToolSchema,
  createTagToolSchema,
  updateBoardToolSchema,
  updateColumnToolSchema,
  updateTagToolSchema,
} from "@/lib/schemas/mcp-boards";

const ID = "11111111-1111-4111-8111-111111111111";

describe("board/column/tag tool schemas convert to JSON Schema (as the MCP SDK does)", () => {
  it.each([
    ["create_board", createBoardToolSchema],
    ["update_board", updateBoardToolSchema],
    ["create_column", createColumnToolSchema],
    ["update_column", updateColumnToolSchema],
    ["create_tag", createTagToolSchema],
    ["update_tag", updateTagToolSchema],
  ])("%s", (_name, schema) => {
    const json = z.toJSONSchema(schema, { io: "input" });
    expect(json.type).toBe("object");
    expect(json.additionalProperties).toBe(false);
  });
});

describe("create_board", () => {
  it("fills in a default color and icon", () => {
    expect(createBoardToolSchema.parse({ name: "Podcast" })).toEqual({
      name: "Podcast",
      color: "indigo",
      icon: "layout-grid",
    });
  });

  it("refuses colors and icons outside the app's lists, and unknown fields", () => {
    expect(createBoardToolSchema.safeParse({ name: "A", color: "#ff0000" }).success).toBe(false);
    expect(createBoardToolSchema.safeParse({ name: "A", icon: "skull" }).success).toBe(false);
    expect(createBoardToolSchema.safeParse({ name: "A", archived: true }).success).toBe(false);
  });
});

describe("update tools need at least one change", () => {
  it.each([
    [updateBoardToolSchema, { boardId: ID }, { boardId: ID, color: "red" }],
    [updateColumnToolSchema, { columnId: ID }, { columnId: ID, color: null }],
    [updateTagToolSchema, { tagId: ID }, { tagId: ID, name: "combat" }],
  ])("refuses an id alone, accepts one change", (schema, idOnly, oneChange) => {
    expect(schema.safeParse(idOnly).success).toBe(false);
    expect(schema.safeParse(oneChange).success).toBe(true);
  });
});

describe("columns", () => {
  it("checks the name length and the position range", () => {
    expect(createColumnToolSchema.safeParse({ boardId: ID, name: "x".repeat(41) }).success).toBe(false);
    expect(createColumnToolSchema.safeParse({ boardId: ID, name: "QA", position: 12 }).success).toBe(false);
    expect(createColumnToolSchema.parse({ boardId: ID, name: "  QA  ", position: 0 })).toEqual({
      boardId: ID,
      name: "QA",
      position: 0,
    });
  });
});

describe("tags", () => {
  it("checks the name and fills in a default color", () => {
    expect(createTagToolSchema.safeParse({ boardId: ID, name: "" }).success).toBe(false);
    expect(createTagToolSchema.safeParse({ boardId: ID, name: "x".repeat(31) }).success).toBe(false);
    expect(createTagToolSchema.parse({ boardId: ID, name: "combat" }).color).toBe("slate");
  });
});
