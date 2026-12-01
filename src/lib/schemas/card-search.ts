import { z } from "zod";

import { MAX_QUERY_LENGTH } from "@/lib/board-filters";

import { idSchema } from "./boards";
import { prioritySchema } from "./cards";

/**
 * Searching cards across boards (Claude's search_cards tool). Every filter is
 * optional and they combine with AND. Strict: unknown fields are refused.
 * The descriptions are shown to Claude, so they say what each filter does.
 */

export const DUE_SEARCH = ["overdue", "due_soon", "no_date"] as const;
export const MAX_SEARCH_RESULTS = 50;

export const cardSearchSchema = z.strictObject({
  boardId: z
    .union([idSchema, z.literal("inbox")])
    .optional()
    .describe('Only this board (an id from list_boards), or "inbox". Leave out to search all active boards and the inbox.'),
  columnId: idSchema.optional().describe("Only cards in this column (an id from list_boards)."),
  text: z
    .string()
    .trim()
    .min(1)
    .max(MAX_QUERY_LENGTH)
    .optional()
    .describe("Words to find in the card title, description or checklist (any case)."),
  priorities: z.array(prioritySchema).min(1).max(4).optional().describe("Only cards with one of these priorities."),
  tagIds: z.array(idSchema).min(1).max(30).optional().describe("Only cards that have at least one of these tags."),
  blocked: z.boolean().optional().describe("true: only blocked cards; false: only cards that are not blocked."),
  due: z
    .enum(DUE_SEARCH)
    .optional()
    .describe('"overdue": due before today; "due_soon": due today or within 2 days; "no_date": no due date. Dates are in UTC.'),
  limit: z.number().int().min(1).max(MAX_SEARCH_RESULTS).default(25).describe("At most this many cards (1-50)."),
});

export type CardSearch = z.output<typeof cardSearchSchema>;
