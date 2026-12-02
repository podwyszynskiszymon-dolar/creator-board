"use server";

import { revalidatePath } from "next/cache";

import { idSchema } from "@/lib/schemas/boards";
import { assigneeSchema, changeRoleSchema, createInviteSchema, memberSchema } from "@/lib/schemas/sharing";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { lastChangeOf } from "@/server/services/activity";
import { addAssignee, removeAssignee } from "@/server/services/assignees";
import { acceptInvitation, createInvite, declineInvitation, revokeInvite, signUpLink } from "@/server/services/invites";
import { changeRole, removeMember } from "@/server/services/members";

import type { QuickActionResult } from "./actions";

/**
 * Sharing a board, and assigning people to cards. Public endpoints like every
 * Server Action: each checks the user and the input; the database decides who
 * may do what (only the owner invites and manages people, never Claude).
 */

function refresh() {
  revalidatePath("/", "layout");
}

export type InviteResult = {
  error: string | null;
  /** A one-time sign-up link for someone without an account (shown once, for the owner to send). */
  signUpLink?: string | null;
};

export async function inviteAction(boardId: string, email: string, role: string): Promise<InviteResult> {
  await requireUser();
  const parsed = createInviteSchema.safeParse({ boardId, email, role });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the address." };
  const db = await createSupabaseServerClient();
  // The database refuses anyone but the owner (and Claude), so the admin step below only runs for them.
  const created = await createInvite(db, parsed.data);
  if (!created.ok) return { error: created.error };
  const link = await signUpLink(parsed.data.email);
  refresh();
  if (!link.ok) return { error: link.error };
  return { error: null, signUpLink: link.data };
}

export async function revokeInviteAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };
  const db = await createSupabaseServerClient();
  const result = await revokeInvite(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}

export async function changeRoleAction(boardId: string, userId: string, role: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = changeRoleSchema.safeParse({ boardId, userId, role });
  if (!parsed.success) return { error: "Invalid request." };
  const db = await createSupabaseServerClient();
  const result = await changeRole(db, parsed.data.boardId, parsed.data.userId, parsed.data.role);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}

/** The owner removes someone, or you leave (userId = yourself). */
export async function removeMemberAction(boardId: string, userId: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = memberSchema.safeParse({ boardId, userId });
  if (!parsed.success) return { error: "Invalid request." };
  const db = await createSupabaseServerClient();
  const result = await removeMember(db, parsed.data.boardId, parsed.data.userId);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}

export async function acceptInvitationAction(id: string): Promise<{ error: string | null; boardId?: string }> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };
  const db = await createSupabaseServerClient();
  const result = await acceptInvitation(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, boardId: result.data };
}

export async function declineInvitationAction(id: string): Promise<QuickActionResult> {
  await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid request." };
  const db = await createSupabaseServerClient();
  const result = await declineInvitation(db, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null };
}

/** Assigns or unassigns someone (one undoable change, with Undo in the toast). */
export async function setAssigneeAction(cardId: string, userId: string, assigned: boolean): Promise<QuickActionResult> {
  await requireUser();
  const parsed = assigneeSchema.safeParse({ cardId, userId });
  if (!parsed.success) return { error: "Invalid request." };
  const db = await createSupabaseServerClient();
  const result = assigned
    ? await addAssignee(db, parsed.data.cardId, parsed.data.userId)
    : await removeAssignee(db, parsed.data.cardId, parsed.data.userId);
  if (!result.ok) return { error: result.error };
  refresh();
  return { error: null, undoTx: await lastChangeOf(db, result.data.id) };
}
