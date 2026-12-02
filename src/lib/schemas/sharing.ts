import { z } from "zod";

import { idSchema } from "./boards";

export const ROLES = ["editor", "viewer"] as const;
export type MemberRole = (typeof ROLES)[number];
/** The signed-in person's relation to a board. */
export type BoardRole = "owner" | MemberRole;

export const ROLE_LABEL: Record<BoardRole, string> = { owner: "Owner", editor: "Can edit", viewer: "Can view" };

/** An email address, stored in lower case (invitations are matched on it). */
export const inviteEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(320, "That address is too long.")
  .pipe(z.email("Enter a valid email address."));

export const createInviteSchema = z.strictObject({
  boardId: idSchema,
  email: inviteEmailSchema,
  role: z.enum(ROLES, { error: "Pick what they can do." }),
});

export const changeRoleSchema = z.strictObject({
  boardId: idSchema,
  userId: idSchema,
  role: z.enum(ROLES),
});

export const memberSchema = z.strictObject({ boardId: idSchema, userId: idSchema });
export const assigneeSchema = z.strictObject({ cardId: idSchema, userId: idSchema });
