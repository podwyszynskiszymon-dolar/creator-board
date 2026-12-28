"use server";

import { revalidatePath } from "next/cache";

import { getI18n } from "@/i18n/server";
import { copyTitle } from "@/lib/card-copy";
import { idSchema } from "@/lib/schemas/boards";
import { cardIdsSchema } from "@/lib/schemas/cards";
import {
  addChecklistItemSchema,
  addLinkSchema,
  cardTagSchema,
  cardTitleSchema,
  createCardSchema,
  moveCardSchema,
  updateCardSchema,
  updateChecklistItemSchema,
  updateLinkSchema,
} from "@/lib/schemas/cards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { lastChangeOf } from "@/server/services/activity";
import {
  addChecklistItem,
  addLink,
  addTagToCard,
  archiveCard,
  createCard,
  deleteCardPermanently,
  deleteChecklistItem,
  deleteLink,
  duplicateCard,
  moveCard,
  moveCardToBoard,
  removeTagFromCard,
  restoreCard,
  updateCard,
  updateChecklistItem,
  updateLink,
} from "@/server/services/cards";

import type { QuickActionResult } from "../boards/actions";

/**
 * Server Actions for cards. Same pattern everywhere: check the user,
 * validate with the shared rules, call the shared service, refresh the
 * pages that show cards, and return the change id so the toast can Undo.
 */

function refresh() {
  // Board pages show the cards; the layout shows the inbox count.
  revalidatePath("/", "layout");
}

function firstIssue(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? "Check the form.";
}

type Changes = Omit<import("zod").input<typeof updateCardSchema>, "id">;

type NewCardDetails = Pick<import("zod").input<typeof createCardSchema>, "description" | "priority" | "dueDate" | "estimateMinutes">;

/** Creates a card; also returns its id, so the new-card panel can switch to it. */
export async function createCardAction(
  boardId: string | null,
  columnId: string | null,
  title: string,
  details: NewCardDetails = {},
): Promise<QuickActionResult & { cardId?: string }> {
  await requireUser();
  // Picked one by one (not spread), so extra fields sent to this public endpoint are ignored.
  const { description, priority, dueDate, estimateMinutes } = details;
  const parsed = createCardSchema.safeParse({ boardId, columnId, title, description, priority, dueDate, estimateMinutes });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await createCard(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id), cardId: result.data.id };
}

/** Copies a card's content right under it; returns the copy's id so it can be opened. */
export async function duplicateCardAction(id: string): Promise<QuickActionResult & { cardId?: string }> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid card." };
  const db = await createSupabaseServerClient();
  // The title is read here (not sent by the browser), with the suffix in the app's language.
  const { data: card, error } = await db.from("cards").select("title").eq("id", parsed.data).maybeSingle();
  if (error || !card) return { error: "Not found. It may have been deleted." };
  const { t } = await getI18n();
  const title = cardTitleSchema.safeParse(copyTitle(card.title, t.card.copySuffix));
  if (!title.success) return { error: firstIssue(title.error) };
  const result = await duplicateCard(db, parsed.data, title.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id), cardId: result.data.id };
}

export async function updateCardAction(id: string, changes: Changes): Promise<QuickActionResult> {
  await requireUser();
  const parsed = updateCardSchema.safeParse({ id, ...changes });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await updateCard(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

export async function moveCardAction(
  id: string,
  boardId: string | null,
  columnId: string | null,
  toIndex: number,
): Promise<QuickActionResult> {
  await requireUser();
  const parsed = moveCardSchema.safeParse({ id, boardId, columnId, toIndex });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await moveCard(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

/** "Move to board…": the card goes to the bottom of that board's first column. */
export async function moveCardToBoardAction(
  id: string,
  boardId: string,
  columnId?: string,
): Promise<QuickActionResult & { columnName?: string }> {
  await requireUser();
  const card = idSchema.safeParse(id);
  const board = idSchema.safeParse(boardId);
  const column = idSchema.optional().safeParse(columnId);
  if (!card.success || !board.success || !column.success) return { error: "Invalid request." };
  const db = await createSupabaseServerClient();
  const result = await moveCardToBoard(db, card.data, board.data, column.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, card.data), columnName: result.data.columnName };
}

/** What a "many cards at once" action did: how many cards it changed, and how many it could not. */
export type ManyCardsResult = { error: string | null; done: number; failed: number };

/**
 * Runs one card change for each selected card, one after another (so moved
 * cards keep their order at the bottom of the column). Every card goes through
 * the same service and database rules as a single change; a card that fails is
 * counted and the rest still go. Each change is logged on its own (Activity
 * can undo them one by one), so the toast offers no single Undo.
 */
async function forEachCard(
  ids: unknown,
  change: (db: Awaited<ReturnType<typeof createSupabaseServerClient>>, id: string) => Promise<{ ok: boolean }>,
): Promise<ManyCardsResult> {
  await requireUser();
  const parsed = cardIdsSchema.safeParse(ids);
  if (!parsed.success) return { error: firstIssue(parsed.error), done: 0, failed: 0 };
  const db = await createSupabaseServerClient();
  let done = 0;
  for (const id of parsed.data) {
    if ((await change(db, id)).ok) done += 1;
  }
  refresh();
  const failed = parsed.data.length - done;
  return { error: done === 0 ? "Those cards could not be changed. Try again." : null, done, failed };
}

/** Inbox "select many" → Move: the cards go to the bottom of the chosen column. */
export async function moveCardsToBoardAction(ids: string[], boardId: string, columnId: string): Promise<ManyCardsResult> {
  const board = idSchema.safeParse(boardId);
  const column = idSchema.safeParse(columnId);
  if (!board.success || !column.success) return { error: "Invalid request.", done: 0, failed: 0 };
  return forEachCard(ids, (db, id) => moveCardToBoard(db, id, board.data, column.data));
}

/** Inbox "select many" → Archive. */
export async function archiveCardsAction(ids: string[]): Promise<ManyCardsResult> {
  return forEachCard(ids, (db, id) => archiveCard(db, id));
}

export async function archiveCardAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid card." };
  const db = await createSupabaseServerClient();
  const result = await archiveCard(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function restoreCardAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid card." };
  const db = await createSupabaseServerClient();
  const result = await restoreCard(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function deleteCardPermanentlyAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid card." };
  const db = await createSupabaseServerClient();
  const result = await deleteCardPermanently(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null }; // cannot be undone
}

export async function addChecklistItemAction(cardId: string, text: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = addChecklistItemSchema.safeParse({ cardId, text });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await addChecklistItem(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}

export async function updateChecklistItemAction(
  id: string,
  changes: { text?: string; done?: boolean },
): Promise<QuickActionResult> {
  await requireUser();
  const parsed = updateChecklistItemSchema.safeParse({ id, ...changes });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await updateChecklistItem(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

export async function deleteChecklistItemAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid item." };
  const db = await createSupabaseServerClient();
  const result = await deleteChecklistItem(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function addLinkAction(cardId: string, url: string, label: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = addLinkSchema.safeParse({ cardId, url, label });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await addLink(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}

export async function updateLinkAction(id: string, changes: { url?: string; label?: string }): Promise<QuickActionResult> {
  await requireUser();
  const parsed = updateLinkSchema.safeParse({ id, ...changes });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await updateLink(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

export async function deleteLinkAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid link." };
  const db = await createSupabaseServerClient();
  const result = await deleteLink(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function addTagToCardAction(cardId: string, tagId: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = cardTagSchema.safeParse({ cardId, tagId });
  if (!parsed.success) return { error: "Invalid tag." };
  const db = await createSupabaseServerClient();
  const result = await addTagToCard(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}

export async function removeTagFromCardAction(cardId: string, tagId: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = cardTagSchema.safeParse({ cardId, tagId });
  if (!parsed.success) return { error: "Invalid tag." };
  const db = await createSupabaseServerClient();
  const result = await removeTagFromCard(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}
