import "server-only";

import type { z } from "zod";

import { containsPattern } from "@/lib/board-filters";
import { POSITION_STEP, positionForIndex, tooCloseToInsert } from "@/lib/positions";
import type {
  addChecklistItemSchema,
  addLinkSchema,
  cardTagSchema,
  createCardSchema,
  moveCardSchema,
  updateCardSchema,
  updateChecklistItemSchema,
  updateLinkSchema,
} from "@/lib/schemas/cards";
import type { Database } from "@/server/db/database.types";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";
import { photoFilesOfCard, removePhotoFiles, signedUrls } from "./photos";

/**
 * Card business logic, shared by the web app and (later) Claude's MCP tools.
 * Every function runs as the signed-in user, so row-level security limits it
 * to their own cards; limits (500 per board, 20 checklist items, 10 links...)
 * are enforced by the database.
 */

type Priority = Database["public"]["Enums"]["priority"];

/** What a card tile on the board needs (no description: it is shown only in the panel). */
export type CardSummary = {
  id: string;
  columnId: string | null;
  title: string;
  priority: Priority;
  dueDate: string | null;
  /** Planned effort in minutes; null = no estimate. */
  estimateMinutes: number | null;
  blocked: boolean;
  tagIds: string[];
  checklistDone: number;
  checklistTotal: number;
  linkCount: number;
  /** Short-lived link to the small version of the first photo, shown as the tile cover. */
  coverUrl: string | null;
};

export type CardPhoto = { id: string; url: string; thumbUrl: string; width: number; height: number };

export type CardDetail = {
  id: string;
  boardId: string | null;
  columnId: string | null;
  title: string;
  description: string;
  priority: Priority;
  dueDate: string | null;
  /** Planned effort in minutes; null = no estimate. */
  estimateMinutes: number | null;
  blockedReason: string | null;
  tagIds: string[];
  checklist: { id: string; text: string; done: boolean }[];
  links: { id: string; url: string; label: string | null }[];
  photos: CardPhoto[];
  updatedAt: string;
};

const NOT_FOUND = { message: "CB_NOT_FOUND" };

/** All active cards of a board, in column order. */
export function listBoardCards(db: Db, boardId: string): Promise<Result<CardSummary[]>> {
  return listCards(db, boardId);
}

/** All active cards in the inbox (cards on no board), oldest first. */
export function listInboxCards(db: Db): Promise<Result<CardSummary[]>> {
  return listCards(db, null);
}

/**
 * Text search on one board: ids of active cards whose title, description or
 * checklist text contains `query` (any case). Runs as the user, so row-level
 * security keeps it to their own cards. Shared with Claude's search tool later.
 */
export async function searchBoardCardIds(db: Db, boardId: string, query: string): Promise<Result<string[]>> {
  const pattern = containsPattern(query);
  const activeCards = () => db.from("cards").select("id").eq("board_id", boardId).is("archived_at", null);

  const [byTitle, byDescription, byChecklist] = await Promise.all([
    activeCards().ilike("title", pattern),
    activeCards().ilike("description", pattern),
    db
      .from("checklist_items")
      .select("card_id, cards!inner(board_id, archived_at)")
      .eq("cards.board_id", boardId)
      .is("cards.archived_at", null)
      .ilike("text", pattern),
  ]);
  const error = byTitle.error ?? byDescription.error ?? byChecklist.error;
  if (error) return { ok: false, error: friendlyDbError(error) };

  // (No error above means data is there; "?? []" only satisfies TypeScript.)
  const ids = new Set([
    ...(byTitle.data ?? []).map((card) => card.id),
    ...(byDescription.data ?? []).map((card) => card.id),
    ...(byChecklist.data ?? []).map((item) => item.card_id),
  ]);
  return { ok: true, data: [...ids] };
}

/** Card tiles of one board, or of the inbox when boardId is null. */
async function listCards(db: Db, boardId: string | null): Promise<Result<CardSummary[]>> {
  let query = db
    .from("cards")
    .select(
      "id, column_id, title, priority, due_date, estimate_minutes, blocked_reason, position, card_tags!card_tags_card_id_board_id_fkey(tag_id), checklist_items(done), card_links(id), card_photos(thumb_path)",
    )
    .is("archived_at", null);
  query = boardId === null ? query.is("board_id", null) : query.eq("board_id", boardId);
  const { data, error } = await query
    .order("position")
    // Only the first photo of each card is needed (the cover).
    .order("position", { referencedTable: "card_photos" })
    .limit(1, { referencedTable: "card_photos" });
  if (error) return { ok: false, error: friendlyDbError(error) };

  // One request signs all cover links at once.
  const covers = await signedUrls(
    db,
    data.flatMap((card) => card.card_photos.map((photo) => photo.thumb_path)),
  );

  return {
    ok: true,
    data: data.map((card) => ({
      id: card.id,
      columnId: card.column_id,
      title: card.title,
      priority: card.priority,
      dueDate: card.due_date,
      estimateMinutes: card.estimate_minutes,
      blocked: card.blocked_reason !== null,
      tagIds: card.card_tags.map((t) => t.tag_id),
      checklistDone: card.checklist_items.filter((item) => item.done).length,
      checklistTotal: card.checklist_items.length,
      linkCount: card.card_links.length,
      coverUrl: covers.get(card.card_photos[0]?.thumb_path ?? "") ?? null,
    })),
  };
}

/** One card with everything on it (for the details panel). */
export async function getCard(db: Db, id: string): Promise<Result<CardDetail | null>> {
  const { data, error } = await db
    .from("cards")
    .select(
      "id, board_id, column_id, title, description, priority, due_date, estimate_minutes, blocked_reason, updated_at, card_tags!card_tags_card_id_board_id_fkey(tag_id), checklist_items(id, text, done, position), card_links(id, url, label, position), card_photos(id, path, thumb_path, width, height, position)",
    )
    .eq("id", id)
    .is("archived_at", null)
    .order("position", { referencedTable: "checklist_items" })
    .order("position", { referencedTable: "card_links" })
    .order("position", { referencedTable: "card_photos" })
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: true, data: null };

  const links = await signedUrls(
    db,
    data.card_photos.flatMap((photo) => [photo.path, photo.thumb_path]),
  );
  // A photo whose link could not be made is left out rather than shown broken.
  const photos = data.card_photos.flatMap((photo) => {
    const url = links.get(photo.path);
    const thumbUrl = links.get(photo.thumb_path);
    return url && thumbUrl ? [{ id: photo.id, url, thumbUrl, width: photo.width, height: photo.height }] : [];
  });

  return {
    ok: true,
    data: {
      id: data.id,
      boardId: data.board_id,
      columnId: data.column_id,
      title: data.title,
      description: data.description,
      priority: data.priority,
      dueDate: data.due_date,
      estimateMinutes: data.estimate_minutes,
      blockedReason: data.blocked_reason,
      tagIds: data.card_tags.map((t) => t.tag_id),
      checklist: data.checklist_items.map(({ id: itemId, text, done }) => ({ id: itemId, text, done })),
      links: data.card_links.map(({ id: linkId, url, label }) => ({ id: linkId, url, label })),
      photos,
      updatedAt: data.updated_at,
    },
  };
}

/** Position after the last card of a column (or of the inbox when columnId is null). */
async function endOfList(db: Db, columnId: string | null): Promise<Result<number>> {
  let query = db.from("cards").select("position").order("position", { ascending: false }).limit(1);
  query = columnId === null ? query.is("board_id", null) : query.eq("column_id", columnId);
  const { data, error } = await query;
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: (data[0]?.position ?? 0) + POSITION_STEP };
}

/** Adds a card (with optional details) at the bottom of a column, or to the inbox. */
export async function createCard(db: Db, input: z.output<typeof createCardSchema>): Promise<Result<{ id: string }>> {
  const position = await endOfList(db, input.columnId);
  if (!position.ok) return position;

  const { data, error } = await db
    .from("cards")
    .insert({
      board_id: input.boardId,
      column_id: input.columnId,
      title: input.title,
      // One insert with everything: one activity-log entry, so Undo removes the whole card.
      description: input.description ?? "",
      priority: input.priority ?? "none",
      due_date: input.dueDate ?? null,
      estimate_minutes: input.estimateMinutes ?? null,
      position: position.data,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function updateCard(db: Db, input: z.output<typeof updateCardSchema>): Promise<Result<null>> {
  const changes: Database["public"]["Tables"]["cards"]["Update"] = {};
  if (input.title !== undefined) changes.title = input.title;
  if (input.description !== undefined) changes.description = input.description;
  if (input.priority !== undefined) changes.priority = input.priority;
  if (input.dueDate !== undefined) changes.due_date = input.dueDate;
  if (input.estimateMinutes !== undefined) changes.estimate_minutes = input.estimateMinutes;
  if (input.blockedReason !== undefined) changes.blocked_reason = input.blockedReason;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };

  const { data, error } = await db.from("cards").update(changes).eq("id", input.id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

/**
 * Moves a card to a column (or the inbox) at a place in the list. Uses the
 * database function move_card, which also removes the card's tags when it
 * changes board (tags belong to a board), all as one undoable step.
 */
export async function moveCard(db: Db, input: z.output<typeof moveCardSchema>): Promise<Result<null>> {
  let others = await otherPositions(db, input.id, input.columnId);
  if (!others.ok) return others;

  // Dragging again and again between the same two cards halves the gap each
  // time; when it gets too small, number the list 1000, 2000, ... again first.
  if (tooCloseToInsert(others.data, input.toIndex)) {
    // The generated types do not show that null (= the inbox) is allowed; the SQL function accepts it.
    const { error: renumberError } = await db.rpc("renumber_cards", { p_column_id: input.columnId as string });
    if (renumberError) return { ok: false, error: friendlyDbError(renumberError) };
    others = await otherPositions(db, input.id, input.columnId);
    if (!others.ok) return others;
  }

  const { error } = await db.rpc("move_card", {
    p_card_id: input.id,
    // null + null = the inbox (allowed by the SQL function; the generated types say string).
    p_board_id: input.boardId as string,
    p_column_id: input.columnId as string,
    p_position: positionForIndex(others.data, input.toIndex),
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}

/** Positions of the other cards in a column (or the inbox), in order. */
async function otherPositions(db: Db, cardId: string, columnId: string | null): Promise<Result<number[]>> {
  let query = db.from("cards").select("position").is("archived_at", null).neq("id", cardId).order("position");
  query = columnId === null ? query.is("board_id", null) : query.eq("column_id", columnId);
  const { data, error } = await query;
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: data.map((card) => card.position) };
}

/** Moves a card to the bottom of a board's first column (e.g. from the inbox). */
export async function moveCardToBoard(db: Db, cardId: string, boardId: string): Promise<Result<{ columnName: string }>> {
  const { data: column, error } = await db
    .from("board_columns")
    .select("id, name")
    .eq("board_id", boardId)
    .order("position")
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!column) return { ok: false, error: friendlyDbError(NOT_FOUND) };

  // toIndex past the end = the bottom of the column (positionForIndex clamps it).
  const moved = await moveCard(db, { id: cardId, boardId, columnId: column.id, toIndex: 1000 });
  if (!moved.ok) return moved;
  return { ok: true, data: { columnName: column.name } };
}

/** Hides a card; nothing is deleted and it can be undone or restored later. */
export async function archiveCard(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db
    .from("cards")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .is("archived_at", null)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

/**
 * Brings an archived card back to its old column and place (positions are kept
 * while archived). Logged like any change, so it can be undone.
 */
export async function restoreCard(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db
    .from("cards")
    .update({ archived_at: null })
    .eq("id", id)
    .not("archived_at", "is", null)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

/** Deletes a card, its photos and its history for good. Cannot be undone. */
export async function deleteCardPermanently(db: Db, id: string): Promise<Result<null>> {
  const photoFiles = await photoFilesOfCard(db, id);
  const { error } = await db.rpc("delete_permanently", { p_entity_type: "card", p_id: id });
  if (error) return { ok: false, error: friendlyDbError(error) };
  await removePhotoFiles(db, photoFiles);
  return { ok: true, data: null };
}

// --- Checklist --------------------------------------------------------------

export async function addChecklistItem(
  db: Db,
  input: z.output<typeof addChecklistItemSchema>,
): Promise<Result<{ id: string }>> {
  const { data: last, error: lastError } = await db
    .from("checklist_items")
    .select("position")
    .eq("card_id", input.cardId)
    .order("position", { ascending: false })
    .limit(1);
  if (lastError) return { ok: false, error: friendlyDbError(lastError) };

  const { data, error } = await db
    .from("checklist_items")
    .insert({ card_id: input.cardId, text: input.text, position: (last[0]?.position ?? 0) + POSITION_STEP })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function updateChecklistItem(
  db: Db,
  input: z.output<typeof updateChecklistItemSchema>,
): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("checklist_items").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

export async function deleteChecklistItem(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("checklist_items").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

// --- Links ------------------------------------------------------------------

export async function addLink(db: Db, input: z.output<typeof addLinkSchema>): Promise<Result<{ id: string }>> {
  const { data: last, error: lastError } = await db
    .from("card_links")
    .select("position")
    .eq("card_id", input.cardId)
    .order("position", { ascending: false })
    .limit(1);
  if (lastError) return { ok: false, error: friendlyDbError(lastError) };

  const { data, error } = await db
    .from("card_links")
    .insert({
      card_id: input.cardId,
      url: input.url,
      label: input.label ?? null,
      position: (last[0]?.position ?? 0) + POSITION_STEP,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function updateLink(db: Db, input: z.output<typeof updateLinkSchema>): Promise<Result<null>> {
  const { id, ...changes } = input;
  if (Object.keys(changes).length === 0) return { ok: true, data: null };
  const { data, error } = await db.from("card_links").update(changes).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

export async function deleteLink(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("card_links").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: null };
}

// --- Tags on a card -----------------------------------------------------------

/** Puts a board tag on a card. The database refuses a tag from another board. */
export async function addTagToCard(db: Db, input: z.output<typeof cardTagSchema>): Promise<Result<{ id: string }>> {
  const { data: card, error: cardError } = await db
    .from("cards")
    .select("board_id")
    .eq("id", input.cardId)
    .maybeSingle();
  if (cardError) return { ok: false, error: friendlyDbError(cardError) };
  if (!card?.board_id) return { ok: false, error: "Cards in the inbox cannot have tags yet. Move it to a board first." };

  const { data, error } = await db
    .from("card_tags")
    .insert({ card_id: input.cardId, tag_id: input.tagId, board_id: card.board_id })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function removeTagFromCard(db: Db, input: z.output<typeof cardTagSchema>): Promise<Result<{ id: string }>> {
  const { data, error } = await db
    .from("card_tags")
    .delete()
    .eq("card_id", input.cardId)
    .eq("tag_id", input.tagId)
    .select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  const removed = data[0];
  if (!removed) return { ok: false, error: friendlyDbError(NOT_FOUND) };
  return { ok: true, data: removed };
}
