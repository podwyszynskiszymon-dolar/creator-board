"use server";

import { revalidatePath } from "next/cache";

import { idSchema } from "@/lib/schemas/boards";
import { addCommentSchema, editCommentSchema } from "@/lib/schemas/comments";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { lastChangeOf } from "@/server/services/activity";
import { addComment, deleteComment, editComment } from "@/server/services/comments";

import type { QuickActionResult } from "../boards/actions";

/**
 * Card comments from the web app. Public endpoints like every Server Action:
 * each checks the user and the input; the database decides who wrote a
 * comment and allows edits and deletes only to that person.
 */

function firstIssue(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? "Check the comment.";
}

export async function addCommentAction(cardId: string, body: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = addCommentSchema.safeParse({ cardId, body });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await addComment(db, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}

export async function editCommentAction(id: string, body: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = editCommentSchema.safeParse({ id, body });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await editComment(db, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null, undoTx: await lastChangeOf(db, parsed.data.id) };
}

export async function deleteCommentAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid comment." };
  const db = await createSupabaseServerClient();
  const result = await deleteComment(db, parsed.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { error: null, undoTx: await lastChangeOf(db, parsed.data) };
}
