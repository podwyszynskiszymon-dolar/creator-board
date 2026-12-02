"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createBoardSchema, idSchema, moveSchema, reorderSchema, updateBoardSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { lastChangeOf } from "@/server/services/activity";
import {
  archiveBoard,
  createBoard,
  deleteBoardPermanently,
  moveBoard,
  reorderBoard,
  restoreBoard,
  updateBoard,
} from "@/server/services/boards";
import { reorderColumn } from "@/server/services/columns";

/**
 * Server Actions for boards. Each one: checks the user, validates the form
 * with the shared zod rules, calls the shared service, and refreshes the
 * pages that show boards (the sidebar is in the layout, hence "layout").
 */

export type BoardFormState = { error: string | null; saved?: boolean };

function boardFields(formData: FormData) {
  return {
    name: formData.get("name"),
    color: formData.get("color"),
    icon: formData.get("icon"),
    // Only Board settings has a key field (a new board gets one from its name).
    key: formData.get("key") ?? undefined,
  };
}

export async function createBoardAction(_previous: BoardFormState, formData: FormData): Promise<BoardFormState> {
  await requireUser();
  const parsed = createBoardSchema.safeParse(boardFields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const db = await createSupabaseServerClient();
  const result = await createBoard(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  redirect(`/boards/${result.data.id}`);
}

export async function updateBoardAction(_previous: BoardFormState, formData: FormData): Promise<BoardFormState> {
  await requireUser();
  const parsed = updateBoardSchema.safeParse({ id: formData.get("id"), ...boardFields(formData) });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };

  const db = await createSupabaseServerClient();
  const result = await updateBoard(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { error: null, saved: true };
}

export async function moveBoardAction(id: string, direction: "up" | "down"): Promise<BoardFormState> {
  const user = await requireUser();
  const parsed = moveSchema.safeParse({ id, direction });
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await moveBoard(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { error: null };
}

/** Result of a quick action; undoTx lets the toast offer "Undo" for exactly this change. */
export type QuickActionResult = { error: string | null; undoTx?: string | null };

export async function archiveBoardAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await archiveBoard(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function restoreBoardAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await restoreBoard(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}

export async function deleteBoardPermanentlyAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await deleteBoardPermanently(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  // No undoTx: a permanent delete cannot be undone.
  return { error: null };
}

export async function reorderBoardAction(id: string, toIndex: number): Promise<QuickActionResult> {
  const user = await requireUser();
  const parsed = reorderSchema.safeParse({ id, toIndex });
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await reorderBoard(db, user.id, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

export async function reorderColumnAction(id: string, toIndex: number): Promise<QuickActionResult> {
  await requireUser();
  const parsed = reorderSchema.safeParse({ id, toIndex });
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await reorderColumn(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/boards/[boardId]", "page");
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}
