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

/** Longest card title (also checked by the database). */
export const MAX_TITLE = 200;

export const cardTitleSchema = z
  .string()
  .trim()
  .min(1, "Give the card a title.")
  .max(MAX_TITLE, "Titles can be at most 200 characters.");

/**
 * Several cards at once (the inbox's "select many"): 1 to 200 different card
 * ids (200 = the most an inbox can hold).
 */
export const cardIdsSchema = z
  .array(idSchema)
  .min(1, "Select at least one card.")
  .max(200, "Select at most 200 cards.")
  .refine((ids) => new Set(ids).size === ids.length, "Each card can be selected once.");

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
 * Card links (in the app AND in Claude's tools):
 *   - spaces at both ends removed
 *   - a valid address that starts with http:// or https:// only. "javascript:alert(1)",
 *     "data:..." or "ftp://..." are refused: clicking them could run code or open
 *     unexpected apps. (Not z.httpUrl(): it also demands a real domain, which would
 *     refuse http://localhost addresses.)
 *   - at most 2000 characters (the database checks the same)
 * (Was Szymon's hand-written task for week 2; written by Claude on 2026-12-02 at his request.)
 */
export const linkUrlSchema = z
  .string()
  .trim()
  .max(2000, "Links can be at most 2000 characters.")
  .pipe(z.url({ protocol: /^https?$/, error: "Enter a web address starting with https:// or http://" }));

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

// --- Attachments (photos and PDFs) -----------------------------------------------
// The same limits are checked by the database (card_attachments) and the storage bucket.

/** The bucket kept its first name when photos became attachments (renaming would orphan files). */
export const PHOTO_BUCKET = "card-photos";
/** Photos and PDFs together. */
export const MAX_ATTACHMENTS_PER_CARD = 5;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Everything a person may store, counted on the board owner's account. */
export const STORAGE_CAP_BYTES = 500 * 1024 * 1024;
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

/**
 * A PDF's name as shown in the list: the part after any folder, trimmed, at
 * most 200 characters. Only the name is kept; the stored file has an id as name.
 */
export const pdfFileNameSchema = z
  .string()
  .transform((name) => name.split(/[\/]/).at(-1)?.trim() ?? "")
  .pipe(z.string().min(1, "The file needs a name.").max(200, "File names can be at most 200 characters."));

/** Sent by the browser after the PDF is uploaded. */
export const finishPdfSchema = z.strictObject({
  cardId: idSchema,
  fileId: idSchema,
  fileName: pdfFileNameSchema,
});
