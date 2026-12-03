"use server";

import { revalidatePath } from "next/cache";

import { idSchema } from "@/lib/schemas/boards";
import { addTimeEntrySchema, editTimeEntrySchema } from "@/lib/schemas/time";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { addTimeEntry, deleteTimeEntry, editTimeEntry, startTimer, stopTimer } from "@/server/services/time";

import type { QuickActionResult } from "../boards/actions";

/**
 * Time tracking from the web app. Public endpoints like every Server Action:
 * each checks the user and the input; the database decides who tracked an
 * entry, keeps one running timer per person and lets people change only their
 * own entries. Not in the activity log, so there is nothing to Undo.
 */

function firstIssue(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? "Check the time entry.";
}

function refresh() {
  // The sidebar timer lives in the layout; tiles and the panel on the pages.
  revalidatePath("/", "layout");
}

export async function startTimerAction(cardId: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(cardId);
  if (!parsed.success) return { error: "Invalid card." };
  const db = await createSupabaseServerClient();
  const result = await startTimer(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}

/** `seconds`: what was recorded; 0 = under a minute, so nothing was kept. */
export async function stopTimerAction(): Promise<QuickActionResult & { seconds?: number | null }> {
  await requireUser();
  const db = await createSupabaseServerClient();
  const result = await stopTimer(db);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, seconds: result.data };
}

export async function addTimeEntryAction(input: {
  cardId: string;
  startedAt: string;
  minutes: number;
  note: string;
}): Promise<QuickActionResult> {
  await requireUser();
  // Picked one by one (not spread), so extra fields sent to this public endpoint are refused by strictObject.
  const parsed = addTimeEntrySchema.safeParse({
    cardId: input.cardId,
    startedAt: input.startedAt,
    minutes: input.minutes,
    note: input.note,
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await addTimeEntry(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}

export async function editTimeEntryAction(id: string, minutes: number, note: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = editTimeEntrySchema.safeParse({ id, minutes, note });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const db = await createSupabaseServerClient();
  const result = await editTimeEntry(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}

export async function deleteTimeEntryAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid time entry." };
  const db = await createSupabaseServerClient();
  const result = await deleteTimeEntry(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}
