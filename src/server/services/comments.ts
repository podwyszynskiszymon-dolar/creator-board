import "server-only";

import type { z } from "zod";

import type { addCommentSchema, editCommentSchema } from "@/lib/schemas/comments";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/**
 * Card comments, shared by the web app and Claude's add_comment tool. The
 * database sets who wrote a comment (author and whether it came through
 * Claude), allows editing and deleting only to its author and never through
 * Claude, logs every change (Undo) and keeps at most 200 per card.
 */

export type CardComment = {
  id: string;
  body: string;
  /** null when the author's account was deleted. */
  authorId: string | null;
  actor: "user" | "claude";
  createdAt: string;
  editedAt: string | null;
};

export async function addComment(db: Db, input: z.output<typeof addCommentSchema>): Promise<Result<{ id: string }>> {
  const { data, error } = await db
    .from("card_comments")
    .insert({ card_id: input.cardId, body: input.body })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function editComment(db: Db, input: z.output<typeof editCommentSchema>): Promise<Result<null>> {
  const { data, error } = await db.from("card_comments").update({ body: input.body }).eq("id", input.id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  // Row-level security hides other people's comments from updates: nothing changed means "not yours".
  if (data.length === 0) return { ok: false, error: "You can only edit your own comments." };
  return { ok: true, data: null };
}

export async function deleteComment(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("card_comments").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: "You can only delete your own comments." };
  return { ok: true, data: null };
}
