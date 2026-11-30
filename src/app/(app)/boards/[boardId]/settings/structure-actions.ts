"use server";

import { revalidatePath } from "next/cache";

import {
  createColumnSchema,
  createTagSchema,
  idSchema,
  renameColumnSchema,
  updateColumnSchema,
  updateTagSchema,
} from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { lastChangeOf } from "@/server/services/activity";
import {
  createColumn,
  deleteColumn,
  deleteColumnMovingCards,
  renameColumn,
  updateColumn,
} from "@/server/services/columns";
import { createTag, deleteTag, updateTag } from "@/server/services/tags";

import type { QuickActionResult } from "../../actions";

/**
 * Server Actions for a board's columns and tags. Same pattern as the board
 * actions: check the user, validate with the shared rules, call the shared
 * service, refresh the board pages, and return the change id for "Undo".
 */

function refreshBoardPages() {
  // The board page and its settings page both show columns and tags.
  revalidatePath("/boards/[boardId]", "layout");
}

function firstIssue(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? "Check the form.";
}

export async function createColumnAction(boardId: string, name: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = createColumnSchema.safeParse({ boardId, name });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const db = await createSupabaseServerClient();
  const result = await createColumn(db, parsed.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}

export async function renameColumnAction(id: string, name: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = renameColumnSchema.safeParse({ id, name });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const db = await createSupabaseServerClient();
  const result = await renameColumn(db, parsed.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

export async function updateColumnAction(
  id: string,
  changes: { name?: string; color?: string | null },
): Promise<QuickActionResult> {
  await requireUser();
  const parsed = updateColumnSchema.safeParse({ id, ...changes });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const db = await createSupabaseServerClient();
  const result = await updateColumn(db, parsed.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

export async function deleteColumnMovingCardsAction(id: string, targetColumnId: string): Promise<QuickActionResult> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  const parsedTarget = idSchema.safeParse(targetColumnId);
  if (!parsedId.success || !parsedTarget.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await deleteColumnMovingCards(db, parsedId.data, parsedTarget.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  return { error: null, undoTx: await lastChangeOf(db, parsedId.data) };
}

export async function deleteColumnAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await deleteColumn(db, parsed.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  // The delete is logged too, so Undo brings the column back.
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function createTagAction(boardId: string, name: string, color: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = createTagSchema.safeParse({ boardId, name, color });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const db = await createSupabaseServerClient();
  const result = await createTag(db, parsed.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}

export async function deleteTagAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await deleteTag(db, parsed.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function updateTagAction(
  id: string,
  changes: { name?: string; color?: string },
): Promise<QuickActionResult> {
  await requireUser();
  const parsed = updateTagSchema.safeParse({ id, ...changes });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const db = await createSupabaseServerClient();
  const result = await updateTag(db, parsed.data);
  if (!result.ok) return { error: result.error };

  refreshBoardPages();
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}
