"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createBoardSchema, idSchema, moveSchema, updateBoardSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { archiveBoard, createBoard, moveBoard, updateBoard } from "@/server/services/boards";

/**
 * Server Actions for boards. Each one: checks the user, validates the form
 * with the shared zod rules, calls the shared service, and refreshes the
 * pages that show boards (the sidebar is in the layout, hence "layout").
 */

export type BoardFormState = { error: string | null; saved?: boolean };

function boardFields(formData: FormData) {
  return { name: formData.get("name"), color: formData.get("color"), icon: formData.get("icon") };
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
  await requireUser();
  const parsed = moveSchema.safeParse({ id, direction });
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await moveBoard(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { error: null };
}

export async function archiveBoardAction(id: string): Promise<BoardFormState> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };

  const db = await createSupabaseServerClient();
  const result = await archiveBoard(db, parsed.data);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  redirect("/?archived=board");
}
