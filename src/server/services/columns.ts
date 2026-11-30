import "server-only";

import type { z } from "zod";

import { POSITION_STEP, positionAfterMove, positionForIndex } from "@/lib/positions";
import type {
  createColumnSchema,
  moveSchema,
  renameColumnSchema,
  reorderSchema,
  updateColumnSchema,
} from "@/lib/schemas/boards";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/** Columns of one board, in order. */
async function columnsOf(db: Db, boardId: string) {
  return db.from("board_columns").select("id, position").eq("board_id", boardId).order("position");
}

/** Adds a column at the end of the board. The database enforces the 12-column limit. */
export async function createColumn(db: Db, input: z.output<typeof createColumnSchema>): Promise<Result<{ id: string }>> {
  const { data: existing, error: listError } = await columnsOf(db, input.boardId);
  if (listError) return { ok: false, error: friendlyDbError(listError) };
  const last = existing.at(-1)?.position ?? 0;

  const { data, error } = await db
    .from("board_columns")
    .insert({ board_id: input.boardId, name: input.name, position: last + POSITION_STEP })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function renameColumn(db: Db, input: z.output<typeof renameColumnSchema>): Promise<Result<null>> {
  const { data, error } = await db.from("board_columns").update({ name: input.name }).eq("id", input.id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}

/** Name and/or color of a column (from the column menu or click-to-rename). */
export async function updateColumn(db: Db, input: z.output<typeof updateColumnSchema>): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("board_columns").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}

/** "up" = to the left, "down" = to the right. */
export async function moveColumn(db: Db, input: z.output<typeof moveSchema>): Promise<Result<null>> {
  const { data: column, error: findError } = await db
    .from("board_columns")
    .select("board_id")
    .eq("id", input.id)
    .maybeSingle();
  if (findError) return { ok: false, error: friendlyDbError(findError) };
  if (!column) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };

  const { data: siblings, error: listError } = await columnsOf(db, column.board_id);
  if (listError) return { ok: false, error: friendlyDbError(listError) };
  const index = siblings.findIndex((c) => c.id === input.id);
  const position = positionAfterMove(
    siblings.map((c) => c.position),
    index,
    input.direction,
  );
  if (position === null) return { ok: true, data: null };

  const { error } = await db.from("board_columns").update({ position }).eq("id", input.id);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Drag and drop: puts a column at `toIndex` on its board (one row changes). */
export async function reorderColumn(db: Db, input: z.output<typeof reorderSchema>): Promise<Result<null>> {
  const { data: column, error: findError } = await db
    .from("board_columns")
    .select("board_id")
    .eq("id", input.id)
    .maybeSingle();
  if (findError) return { ok: false, error: friendlyDbError(findError) };
  if (!column) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };

  const { data: siblings, error: listError } = await columnsOf(db, column.board_id);
  if (listError) return { ok: false, error: friendlyDbError(listError) };
  const others = siblings.filter((c) => c.id !== input.id).map((c) => c.position);

  const { error } = await db
    .from("board_columns")
    .update({ position: positionForIndex(others, input.toIndex) })
    .eq("id", input.id);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/**
 * Removes a column that still has cards: they move to `targetColumnId` (same
 * board) first. One database transaction, so Undo restores everything.
 */
export async function deleteColumnMovingCards(db: Db, id: string, targetColumnId: string): Promise<Result<null>> {
  const { error } = await db.rpc("delete_column_moving_cards", {
    p_column_id: id,
    p_target_column_id: targetColumnId,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Removes an empty column. The database refuses if it has cards or only 2 columns remain. */
export async function deleteColumn(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("board_columns").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}
