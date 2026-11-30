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

export async function updateTag(db: Db, input: z.output<typeof updateTagSchema>): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("tags").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  return { ok: true, data: null };
}
