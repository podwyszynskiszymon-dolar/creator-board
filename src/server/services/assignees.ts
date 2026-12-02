import "server-only";

import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/**
 * Who works on a card: people on its board (owner and members), at most 5.
 * The database checks both, logs every change (Undo) and removes assignments
 * when someone leaves the board or the card moves to another board.
 */

export async function addAssignee(db: Db, cardId: string, userId: string): Promise<Result<{ id: string }>> {
  const { data: card, error: cardError } = await db.from("cards").select("board_id").eq("id", cardId).maybeSingle();
  if (cardError) return { ok: false, error: friendlyDbError(cardError) };
  if (!card) return { ok: false, error: friendlyDbError({ message: "CB_NOT_FOUND" }) };
  if (!card.board_id) return { ok: false, error: "Inbox cards cannot be assigned. Move the card to a board first." };

  const { data, error } = await db
    .from("card_assignees")
    .insert({ card_id: cardId, board_id: card.board_id, assignee_id: userId })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "That person is already assigned." };
    return { ok: false, error: friendlyDbError(error) };
  }
  return { ok: true, data };
}

export async function removeAssignee(db: Db, cardId: string, userId: string): Promise<Result<{ id: string }>> {
  const { data, error } = await db
    .from("card_assignees")
    .delete()
    .eq("card_id", cardId)
    .eq("assignee_id", userId)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  const removed = data[0];
  if (!removed) return { ok: false, error: "That person is not assigned to this card." };
  return { ok: true, data: removed };
}
