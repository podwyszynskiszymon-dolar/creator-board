import "server-only";

import type { z } from "zod";

import { publicEnv } from "@/lib/env";
import type { createInviteSchema, MemberRole } from "@/lib/schemas/sharing";
import { createAdminClient } from "@/server/db/admin-client";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/**
 * Invitations. The owner invites an email address; the person sees the
 * invitation on their Dashboard (matched on their verified login email) and
 * accepts or declines it. The database checks everything (owner only, never
 * Claude, at most 10 people, single use, 7 days).
 *
 * Someone without an account gets a one-time sign-up link instead, which the
 * owner copies and sends themselves: no email goes through a third party.
 */

export type PendingInvite = { id: string; email: string; role: MemberRole; expiresAt: string };

export async function listInvites(db: Db, boardId: string): Promise<Result<PendingInvite[]>> {
  const { data, error } = await db
    .from("board_invites")
    .select("id, email, role, expires_at")
    .eq("board_id", boardId)
    .gt("expires_at", new Date().toISOString())
    .order("created_at");
  if (error) return { ok: false, error: friendlyDbError(error) };
  return {
    ok: true,
    data: data.map((invite) => ({ id: invite.id, email: invite.email, role: invite.role as MemberRole, expiresAt: invite.expires_at })),
  };
}

export async function createInvite(db: Db, input: z.output<typeof createInviteSchema>): Promise<Result<{ id: string }>> {
  const { data, error } = await db
    .from("board_invites")
    .insert({ board_id: input.boardId, email: input.email, role: input.role })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

/** The address of an invitation, read as the signed-in owner (row-level security: only they can). */
export async function inviteEmail(db: Db, id: string): Promise<Result<string>> {
  const { data, error } = await db.from("board_invites").select("email").eq("id", id).maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: false, error: "Not found. It may have been accepted or withdrawn already." };
  return { ok: true, data: data.email };
}

export async function revokeInvite(db: Db, id: string): Promise<Result<null>> {
  const { data, error } = await db.from("board_invites").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: "Not found. It may have been accepted or withdrawn already." };
  return { ok: true, data: null };
}

/**
 * A one-time link that creates the invited person's account and lets them
 * choose a password, or null when the address already has an account (they
 * simply log in and find the invitation on their Dashboard).
 *
 * Uses the admin client (secret key): only an admin may create an account
 * while public sign-up is off. Decided exception (Szymon, 2026-12-02), like
 * account deletion; called only after the owner's own invitation was read
 * with the owner's login (inviteEmail), so the owner check has already happened.
 */
export async function signUpLink(email: string): Promise<Result<string | null>> {
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    // The secret key is not set up here (for example in the browser tests).
    return { ok: false, error: "Sign-up links are not available here. Ask them to sign up another way." };
  }
  const { data, error } = await admin.auth.admin.generateLink({ type: "invite", email });
  if (error) {
    if (error.code === "email_exists" || error.status === 422) return { ok: true, data: null };
    console.error("invite link failed", { status: error.status, code: error.code });
    return { ok: false, error: "The invitation is saved, but the sign-up link could not be made. Try again." };
  }
  const link = new URL("/auth/confirm", publicEnv.NEXT_PUBLIC_SITE_URL);
  link.searchParams.set("token_hash", data.properties.hashed_token);
  link.searchParams.set("type", "invite");
  return { ok: true, data: link.href };
}

/** Invitations for the signed-in person (their verified login email). */
export type MyInvitation = {
  id: string;
  boardName: string;
  boardIcon: string;
  boardColor: string;
  ownerName: string | null;
  role: MemberRole;
  expiresAt: string;
};

export async function myInvitations(db: Db): Promise<Result<MyInvitation[]>> {
  const { data, error } = await db.rpc("my_invitations");
  if (error) return { ok: false, error: friendlyDbError(error) };
  return {
    ok: true,
    data: data.map((row) => ({
      id: row.id,
      boardName: row.board_name,
      boardIcon: row.board_icon,
      boardColor: row.board_color,
      ownerName: row.owner_name,
      role: row.role as MemberRole,
      expiresAt: row.expires_at,
    })),
  };
}

export async function acceptInvitation(db: Db, id: string): Promise<Result<string>> {
  const { data, error } = await db.rpc("accept_invitation", { p_invite_id: id });
  if (error || !data) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data };
}

export async function declineInvitation(db: Db, id: string): Promise<Result<null>> {
  const { error } = await db.rpc("decline_invitation", { p_invite_id: id });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: null };
}
