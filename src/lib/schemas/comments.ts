import { z } from "zod";

import { idSchema } from "./boards";

/** Plain text, 1-2,000 characters (the database checks the same). Shown as text, never as HTML. */
export const commentBodySchema = z
  .string()
  .trim()
  .min(1, "Write something first.")
  .max(2000, "Keep a comment under 2,000 characters.");

export const addCommentSchema = z.strictObject({ cardId: idSchema, body: commentBodySchema });
export const editCommentSchema = z.strictObject({ id: idSchema, body: commentBodySchema });
