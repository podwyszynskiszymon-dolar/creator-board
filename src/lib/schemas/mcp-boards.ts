import { z } from "zod";

import { boardIconSchema, boardNameSchema, colorSchema, columnNameSchema, idSchema, tagNameSchema } from "./boards";

/**
 * Inputs of Claude's board, column and tag tools. Same field rules as Board
 * settings, strict (unknown fields refused), with descriptions for Claude.
 * Tested in tests/unit/mcp-board-schemas.test.ts.
 */

/** At least one field besides the id must be given. */
const hasChange = (idKey: string) => (input: Record<string, unknown>) =>
  Object.keys(input).some((key) => key !== idKey);

export const createBoardToolSchema = z.strictObject({
  name: boardNameSchema.describe("Board name, 1-60 characters."),
  color: colorSchema.default("indigo").describe("One of the palette colors."),
  icon: boardIconSchema.default("layout-grid").describe("One of the allowed icon names."),
});

export const updateBoardToolSchema = z
  .strictObject({
    boardId: idSchema.describe("An active board's id from list_boards."),
    name: boardNameSchema.optional(),
    color: colorSchema.optional(),
    icon: boardIconSchema.optional(),
  })
  .refine(hasChange("boardId"), { message: "Give at least one change." });

export const createColumnToolSchema = z.strictObject({
  boardId: idSchema.describe("The board to add the column to (from list_boards)."),
  name: columnNameSchema.describe("Column name, 1-40 characters."),
  color: colorSchema.optional().describe("Optional column color."),
  position: z
    .number()
    .int()
    .min(0)
    .max(11)
    .optional()
    .describe("Where it goes among the board's columns: 0 = first. Leave out to add it at the end."),
});

export const updateColumnToolSchema = z
  .strictObject({
    columnId: idSchema.describe("The column's id from list_boards."),
    name: columnNameSchema.optional(),
    color: colorSchema.nullable().optional().describe("A palette color, or null for no color."),
    position: z.number().int().min(0).max(11).optional().describe("Move the column to this place: 0 = first."),
  })
  .refine(hasChange("columnId"), { message: "Give at least one change." });

export const createTagToolSchema = z.strictObject({
  boardId: idSchema.describe("The board the tag belongs to (from list_boards)."),
  name: tagNameSchema.describe("Tag name, 1-30 characters, unique on its board (any case)."),
  color: colorSchema.default("slate"),
});

export const updateTagToolSchema = z
  .strictObject({
    tagId: idSchema.describe("The tag's id from list_boards."),
    name: tagNameSchema.optional(),
    color: colorSchema.optional(),
  })
  .refine(hasChange("tagId"), { message: "Give at least one change." });
