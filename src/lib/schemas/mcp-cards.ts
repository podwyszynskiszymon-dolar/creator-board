import { z } from "zod";

import { idSchema } from "./boards";
import { commentBodySchema } from "./comments";
import {
  blockedReasonSchema,
  cardTitleSchema,
  checklistTextSchema,
  descriptionSchema,
  dueDateSchema,
  estimateMinutesSchema,
  linkLabelSchema,
  linkUrlSchema,
  prioritySchema,
} from "./cards";

/**
 * Inputs of Claude's card tools. They reuse the app's field rules (same limits,
 * same messages) and are strict: unknown fields are refused. Descriptions are
 * shown to Claude. Pure, so they are unit-tested (tests/unit/mcp-card-schemas.test.ts).
 */

const tagIdsSchema = z.array(idSchema).min(1).max(30);

export const createCardToolSchema = z.strictObject({
  columnId: idSchema
    .optional()
    .describe("Put the card at the bottom of this column (an id from list_boards). Its board is implied."),
  boardId: idSchema
    .optional()
    .describe("Put the card at the bottom of this board's first column. Leave out both ids for the inbox."),
  title: cardTitleSchema.describe("Short title, 1-200 characters."),
  description: descriptionSchema.optional().describe("Plain text, up to 10,000 characters."),
  priority: prioritySchema.optional(),
  dueDate: dueDateSchema.optional().describe("YYYY-MM-DD, or null for none."),
  estimateMinutes: estimateMinutesSchema.optional().describe("Planned effort in whole minutes (1 to 59940), or null."),
  tagIds: tagIdsSchema.optional().describe("Tags of the same board (ids from list_boards). Not for inbox cards."),
});

export const updateCardToolSchema = z
  .strictObject({
    cardId: idSchema.describe("The card to change (from search_cards or get_card)."),
    title: cardTitleSchema.optional(),
    description: descriptionSchema.optional().describe("Replaces the whole description."),
    priority: prioritySchema.optional(),
    dueDate: dueDateSchema.optional().describe("YYYY-MM-DD, or null to remove the due date."),
    estimateMinutes: estimateMinutesSchema.optional().describe("Whole minutes, or null to remove the estimate."),
    blockedReason: blockedReasonSchema
      .optional()
      .describe("Why the card is blocked; empty text or null means it is not blocked."),
    addChecklistItems: z
      .array(checklistTextSchema)
      .min(1)
      .max(20)
      .optional()
      .describe("New checklist items, added at the end in this order (a card holds at most 20)."),
    updateChecklistItems: z
      .array(
        z.strictObject({
          id: idSchema.describe("Checklist item id from get_card."),
          text: checklistTextSchema.optional(),
          done: z.boolean().optional(),
        }),
      )
      .min(1)
      .max(20)
      .optional()
      .describe("Rename items and/or tick (done: true) or untick them."),
    addLinks: z
      .array(z.strictObject({ url: linkUrlSchema.describe("http(s) address"), label: linkLabelSchema.optional() }))
      .min(1)
      .max(10)
      .optional()
      .describe("New links (a card holds at most 10)."),
    addTagIds: tagIdsSchema.optional().describe("Tags of the card's board to add (ids from list_boards)."),
    addAssigneeIds: z
      .array(idSchema)
      .min(1)
      .max(5)
      .optional()
      .describe("Assign people on the card's board (person ids from list_boards; a card holds at most 5)."),
  })
  .refine((input) => Object.keys(input).some((key) => key !== "cardId"), {
    message: "Give at least one change.",
  });

export const moveCardToolSchema = z
  .strictObject({
    cardId: idSchema,
    columnId: idSchema.optional().describe("Move into this column (on its board)."),
    boardId: idSchema
      .optional()
      .describe("Move to another board's first column. The card's tags are removed (tags belong to a board)."),
    inbox: z.literal(true).optional().describe("true: move the card to the inbox (its tags are removed)."),
    position: z.enum(["top", "bottom"]).default("bottom").describe("Where in the column or inbox."),
  })
  .refine((move) => [move.columnId, move.boardId, move.inbox].filter((target) => target !== undefined).length === 1, {
    message: "Give exactly one destination: columnId, boardId or inbox.",
  });

export const removeFromCardToolSchema = z
  .strictObject({
    cardId: idSchema,
    // Each item is named by its id AND its current text, so the approval prompt
    // shows the user what is being removed; the server checks they match.
    checklistItems: z
      .array(
        z.strictObject({
          id: idSchema,
          text: z.string().describe("The item's current text, exactly as get_card returned it."),
        }),
      )
      .min(1)
      .max(20)
      .optional(),
    links: z
      .array(
        z.strictObject({
          id: idSchema,
          url: z.string().describe("The link's current address, exactly as get_card returned it."),
        }),
      )
      .min(1)
      .max(10)
      .optional(),
    tags: z
      .array(
        z.strictObject({
          id: idSchema,
          name: z.string().describe("The tag's current name, exactly as get_card returned it."),
        }),
      )
      .min(1)
      .max(30)
      .optional(),
    assigneeIds: z
      .array(idSchema)
      .min(1)
      .max(5)
      .optional()
      .describe("Unassign these people (ids from get_card's assigneeIds)."),
  })
  .refine((input) => Boolean(input.checklistItems ?? input.links ?? input.tags ?? input.assigneeIds), {
    message: "Name at least one checklist item, link, tag or assignee to remove.",
  });

export type CreateCardToolInput = z.output<typeof createCardToolSchema>;
export type UpdateCardToolInput = z.output<typeof updateCardToolSchema>;
export type MoveCardToolInput = z.output<typeof moveCardToolSchema>;
export type RemoveFromCardToolInput = z.output<typeof removeFromCardToolSchema>;

export const addCommentToolSchema = z.strictObject({
  cardId: idSchema.describe("The card's id (from search_cards)."),
  text: commentBodySchema.describe("The comment, plain text, at most 2,000 characters."),
});
