import { z } from "zod";

import { MAX_ESTIMATE_MINUTES } from "@/lib/estimate";

import { idSchema } from "./boards";

/**
 * Rules for cards and everything on them. Shared by the forms, the server
 * actions and (later) Claude's MCP tools. The database checks the same
 * limits again (see supabase/migrations/..._01_schema.sql).
 */

export const PRIORITIES = ["none", "low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const cardTitleSchema = z
  .string()
  .trim()
  .min(1, "Give the card a title.")
  .max(200, "Titles can be at most 200 characters.");

export const descriptionSchema = z
  .string()
  .max(10_000, "Descriptions can be at most 10,000 characters.")
  .transform((value) => value.trimEnd());

export const prioritySchema = z.enum(PRIORITIES, { error: "Pick a priority." });

/** A calendar date like 2026-12-24, or null for "no due date". */
export const dueDateSchema = z.iso.date({ error: "Pick a valid date." }).nullable();

/** Time estimate in whole minutes (1 minute .. 999 hours), or null for "no estimate". */
export const estimateMinutesSchema = z
  .number({ error: "Use hours and minutes, for example 1h 30m." })
  .int()
  .min(1, "An estimate must be at least 1 minute.")
  .max(MAX_ESTIMATE_MINUTES, "An estimate can be at most 999 hours.")
  .nullable();

/** Empty text means "not blocked" (stored as null). */
export const blockedReasonSchema = z
  .string()
  .trim()
  .max(500, "Keep the reason under 500 characters.")
  .transform((value) => (value === "" ? null : value))
  .nullable();

export const checklistTextSchema = z
  .string()
  .trim()
  .min(1, "Write something for the checklist item.")
  .max(300, "Checklist items can be at most 300 characters.");

/**
 * ---------------------------------------------------------------------------
 * HAND-WRITTEN TASK FOR SZYMON (week 2)
 * ---------------------------------------------------------------------------
 * Make linkUrlSchema strict so tests/unit/link-url.test.ts passes:
 *   - spaces at the start and end are removed
 *   - must be a valid URL, AND start with http:// or https://
 *     (so "javascript:alert(1)" or "ftp://..." are rejected: they could be
 *     used to run code or open unexpected apps when someone clicks the link)
 *   - at most 2000 characters
 *   - friendly messages, e.g. "Enter a web address starting with https://"
 * Hint: z.url() accepts an option { protocol: /^https?$/ }. Docs: https://zod.dev/api
 * ---------------------------------------------------------------------------
 */
export const linkUrlSchema = z.string();

export const linkLabelSchema = z
  .string()
  .trim()
  .max(100, "Labels can be at most 100 characters.")
  .transform((value) => (value === "" ? null : value))
  .nullable();

/** New card: on a board (board + column) or in the inbox (neither). */
export const createCardSchema = z
  .object({
    boardId: idSchema.nullable(),
    columnId: idSchema.nullable(),
    title: cardTitleSchema,
    // Optional details from the new-card panel, saved together with the card.
    description: descriptionSchema.optional(),
    priority: prioritySchema.optional(),
    dueDate: dueDateSchema.optional(),
    estimateMinutes: estimateMinutesSchema.optional(),
  })
  .refine((card) => (card.boardId === null) === (card.columnId === null), {
    message: "Choose both a board and a column, or neither for the inbox.",
  });

export const updateCardSchema = z.object({
  id: idSchema,
  title: cardTitleSchema.optional(),
  description: descriptionSchema.optional(),
  priority: prioritySchema.optional(),
  dueDate: dueDateSchema.optional(),
  estimateMinutes: estimateMinutesSchema.optional(),
  blockedReason: blockedReasonSchema.optional(),
});

/** Move a card to a column (or the inbox) at a place in the list (0 = top). */
export const moveCardSchema = z
  .object({
    id: idSchema,
    boardId: idSchema.nullable(),
    columnId: idSchema.nullable(),
    toIndex: z.int().min(0).max(1000),
  })
  .refine((move) => (move.boardId === null) === (move.columnId === null), {
    message: "Choose both a board and a column, or neither for the inbox.",
  });

export const addChecklistItemSchema = z.object({ cardId: idSchema, text: checklistTextSchema });
export const updateChecklistItemSchema = z.object({
  id: idSchema,
  text: checklistTextSchema.optional(),
  done: z.boolean().optional(),
});

export const addLinkSchema = z.object({ cardId: idSchema, url: linkUrlSchema, label: linkLabelSchema.optional() });
export const updateLinkSchema = z.object({
  id: idSchema,
  url: linkUrlSchema.optional(),
  label: linkLabelSchema.optional(),
});

export const cardTagSchema = z.object({ cardId: idSchema, tagId: idSchema });

// --- Photos -------------------------------------------------------------------
// The same limits are checked by the database (card_photos) and the storage bucket.

export const PHOTO_BUCKET = "card-photos";
export const MAX_PHOTOS_PER_CARD = 3;
/** Largest side, in pixels, of a stored photo (it is resized in the browser first). */
export const MAX_PHOTO_SIDE = 2000;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
/** File types accepted from the user's device (every photo is then re-saved as WebP). */
export const PHOTO_INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const photoSideSchema = z.int().min(1).max(MAX_PHOTO_SIDE);

/** Sent by the browser after both files are uploaded. */
export const finishPhotoSchema = z.strictObject({
  cardId: idSchema,
  photoId: idSchema,
  width: photoSideSchema,
  height: photoSideSchema,
  sizeBytes: z.int().min(1).max(MAX_PHOTO_BYTES),
});
