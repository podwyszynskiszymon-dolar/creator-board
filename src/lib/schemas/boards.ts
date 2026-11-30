import { z } from "zod";

/**
 * Rules for boards, columns and tags. Used by the forms (instant feedback),
 * the server actions and, later, Claude's MCP tools. The limits match the
 * database constraints in supabase/migrations/..._01_schema.sql, which stay
 * the final safety net.
 */

/** The 10 colors the database accepts (domain public.palette_color). */
export const PALETTE = ["slate", "red", "orange", "amber", "green", "teal", "blue", "indigo", "violet", "pink"] as const;
export type PaletteColor = (typeof PALETTE)[number];

/** Icons a board can use (lucide icon names). The database only checks the length. */
export const BOARD_ICONS = [
  "layout-grid", "gamepad-2", "swords", "map", "trophy", "target", "rocket",
  "clapperboard", "film", "video", "camera", "image",
  "music", "mic", "headphones", "guitar", "piano",
  "palette", "brush", "pen-tool", "notebook-pen", "book-open", "code",
  "lightbulb", "sparkles", "zap", "star", "heart", "flag", "calendar", "briefcase", "folder",
] as const;
export type BoardIcon = (typeof BOARD_ICONS)[number];

export const idSchema = z.uuid();

/**
 * ---------------------------------------------------------------------------
 * HAND-WRITTEN TASK FOR SZYMON (week 1, part 2)
 * ---------------------------------------------------------------------------
 * Make boardNameSchema strict so tests/unit/board-schemas.test.ts passes:
 *   - spaces at the start and end are removed
 *   - at least 1 character after that, with the message "Give the board a name."
 *   - at most 60 characters, with the message "Board names can be at most 60 characters."
 * Look at columnNameSchema below: it is the same idea.
 * ---------------------------------------------------------------------------
 */
export const boardNameSchema = z.string();

export const columnNameSchema = z
  .string()
  .trim()
  .min(1, "Give the column a name.")
  .max(40, "Column names can be at most 40 characters.");

export const tagNameSchema = z
  .string()
  .trim()
  .min(1, "Give the tag a name.")
  .max(30, "Tag names can be at most 30 characters.");

export const colorSchema = z.enum(PALETTE, { error: "Pick one of the colors." });
export const boardIconSchema = z.enum(BOARD_ICONS, { error: "Pick one of the icons." });

export const createBoardSchema = z.object({
  name: boardNameSchema,
  color: colorSchema,
  icon: boardIconSchema,
});

export const updateBoardSchema = z.object({
  id: idSchema,
  name: boardNameSchema.optional(),
  color: colorSchema.optional(),
  icon: boardIconSchema.optional(),
});

export const moveSchema = z.object({
  id: idSchema,
  direction: z.enum(["up", "down"]),
});

/** Drag and drop: put item `id` at position `toIndex` (0 = first) of its list. */
export const reorderSchema = z.object({
  id: idSchema,
  toIndex: z.int().min(0).max(1000),
});

/** An activity-log transaction id, as text (it is a 64-bit number in the database). */
export const txIdSchema = z.string().regex(/^\d{1,18}$/, "Invalid change id.");

export const createColumnSchema = z.object({ boardId: idSchema, name: columnNameSchema });
export const renameColumnSchema = z.object({ id: idSchema, name: columnNameSchema });
/** Column changes from the column menu. color null = no color. */
export const updateColumnSchema = z.object({
  id: idSchema,
  name: columnNameSchema.optional(),
  color: colorSchema.nullable().optional(),
});

export const createTagSchema = z.object({ boardId: idSchema, name: tagNameSchema, color: colorSchema });
export const updateTagSchema = z.object({
  id: idSchema,
  name: tagNameSchema.optional(),
  color: colorSchema.optional(),
});
