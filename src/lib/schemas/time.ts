import { z } from "zod";

import { idSchema } from "./boards";

/**
 * Time entries added or changed by hand. The database checks the same rules
 * again (migration 25): at most 24 hours, nothing in the future.
 */

/** 24 hours: the longest one entry can be. */
export const MAX_ENTRY_MINUTES = 24 * 60;

export const entryMinutesSchema = z
  .number({ error: "Use hours and minutes, for example 45m or 1h 30m." })
  .int()
  .min(1, "An entry must be at least 1 minute.")
  .max(MAX_ENTRY_MINUTES, "An entry can be at most 24 hours.");

/** Optional; empty text means no note. Shown as plain text. */
export const entryNoteSchema = z
  .string()
  .trim()
  .max(200, "Keep a note under 200 characters.")
  .transform((note) => (note === "" ? null : note));

export const addTimeEntrySchema = z.strictObject({
  cardId: idSchema,
  /** When the work started (the browser picks it from the chosen day, in the person's time zone). */
  startedAt: z.iso.datetime({ offset: true, error: "Pick a valid date." }),
  minutes: entryMinutesSchema,
  note: entryNoteSchema,
});

export const editTimeEntrySchema = z.strictObject({
  id: idSchema,
  minutes: entryMinutesSchema,
  note: entryNoteSchema,
});
