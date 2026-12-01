import "server-only";

import type { z } from "zod";

import type { createTagSchema, updateTagSchema } from "@/lib/schemas/boards";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/** Adds a tag to a board. Names are unique per board (ignoring case); max 30 tags. */
export async function createTag(db: Db, input: z.output<typeof createTagSchema>): Promise<Result<{ id: string }>> {
  const { data, error } = await db
    .from("tags")
    .insert({ board_id: input.boardId, name: input.name, color: input.color })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

/**
 * Removes a tag from the board and from every card that has it (the database
 * cascades to card_tags). All of it is one logged change, so Undo restores
 * the tag and puts it back on those cards.
 */
export async function deleteTag(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("tags").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}

export async function updateTag(db: Db, input: z.output<typeof updateTagSchema>): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("tags").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}

/** The active board a tag belongs to (null if there is no such tag on an active board of this user). */
export async function boardOfTag(db: Db, tagId: string): Promise<Result<string | null>> {
  const { data, error } = await db
    .from("tags")
    .select("board_id, boards!inner(archived_at)")
    .eq("id", tagId)
    .is("boards.archived_at", null)
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data?.board_id ?? null };
}
