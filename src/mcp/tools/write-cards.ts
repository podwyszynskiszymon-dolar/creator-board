import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";

import {
  addCommentToolSchema,
  createCardToolSchema,
  moveCardToolSchema,
  removeFromCardToolSchema,
  updateCardToolSchema,
} from "@/lib/schemas/mcp-cards";
import type { Result } from "@/server/errors";
import type { Db } from "@/server/services/boards";
import {
  addChecklistItems,
  addLinks,
  addTagsToCard,
  boardOfColumn,
  createCard,
  firstColumnOfBoard,
  getCardForClaude,
  moveCard,
  removeChecklistItems,
  removeLinks,
  removeTagsFromCard,
  updateCard,
  updateChecklistItem,
} from "@/server/services/cards";
import { addAssignee, removeAssignee } from "@/server/services/assignees";
import { addComment } from "@/server/services/comments";

import { fail, ok } from "../result";
import { runSteps, type Step } from "../steps";

/**
 * The card tools that change data. They call the same services as the web app,
 * through a database client that acts as the user, so row-level security, the
 * limits, the activity log (actor = Claude), Undo and the 30-writes-per-minute
 * limit all apply. Every tool answers with the card as it is afterwards.
 */

const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const NO_CARD = "No active card with this id. It may be archived, deleted, or the id is wrong.";

async function cardResult(db: Db, cardId: string, extra: Record<string, unknown> = {}): Promise<CallToolResult> {
  const card = await getCardForClaude(db, cardId);
  if (!card.ok) return fail(card.error);
  if (!card.data) return fail(NO_CARD);
  return ok({ ...extra, card: card.data });
}

/** Where a new or moved card goes: a column (board implied), a board's first column, or the inbox. */
async function destination(
  db: Db,
  target: { columnId?: string | undefined; boardId?: string | undefined },
): Promise<Result<{ boardId: string | null; columnId: string | null }>> {
  if (target.columnId !== undefined) {
    const board = await boardOfColumn(db, target.columnId);
    if (!board.ok) return board;
    if (!board.data) return { ok: false, error: "No such column on an active board. Use an id from list_boards." };
    return { ok: true, data: { boardId: board.data, columnId: target.columnId } };
  }
  if (target.boardId !== undefined) {
    const column = await firstColumnOfBoard(db, target.boardId);
    if (!column.ok) return column;
    if (!column.data) return { ok: false, error: "No such active board. Use an id from list_boards." };
    return { ok: true, data: { boardId: target.boardId, columnId: column.data } };
  }
  return { ok: true, data: { boardId: null, columnId: null } };
}

export function registerWriteCards(server: McpServer, db: Db) {
  server.registerTool(
    "add_comment",
    {
      title: "Add comment",
      description:
        "Add a comment to a card, shown in the app as written by Claude. Comments cannot be edited or deleted by Claude " +
        "(the person can remove it, or undo it from the app's Activity page). A card holds at most 200 comments.",
      inputSchema: addCommentToolSchema,
      annotations: WRITE,
    },
    async ({ cardId, text }) => {
      // Another user's card looks exactly like a missing one (row-level security hides it).
      const card = await getCardForClaude(db, cardId);
      if (!card.ok) return fail(card.error);
      if (!card.data) return fail(NO_CARD);
      const added = await addComment(db, { cardId, body: text });
      if (!added.ok) return fail(added.error);
      return cardResult(db, cardId, { commentId: added.data.id });
    },
  );

  server.registerTool(
    "create_card",
    {
      title: "Create card",
      description:
        "Add a card at the bottom of a column (columnId), of a board's first column (boardId), or to the inbox (neither). " +
        "For several cards (e.g. breaking a task into small tasks), call this once per card. Undoable from the app's Activity page.",
      inputSchema: createCardToolSchema,
      annotations: WRITE,
    },
    async ({ columnId, boardId, tagIds, ...details }) => {
      const target = await destination(db, { columnId, boardId });
      if (!target.ok) return fail(target.error);
      if (tagIds && target.data.boardId === null)
        return fail("Inbox cards cannot have tags. Give a columnId or boardId.");

      const created = await createCard(db, { ...target.data, ...details });
      if (!created.ok) return fail(created.error);
      if (tagIds) {
        const tagged = await addTagsToCard(db, created.data.id, tagIds);
        if (!tagged.ok) return fail(`The card was created, but its tags were not added: ${tagged.error}`);
      }
      return cardResult(db, created.data.id);
    },
  );

  server.registerTool(
    "update_card",
    {
      title: "Update card",
      description:
        "Change a card: title, description, priority, due date, estimate, blocked reason; add checklist items, rename or " +
        "tick them; add links; add tags. Several new checklist items in one call are saved together (one Undo). This tool " +
        "never removes anything: use remove_from_card for that.",
      inputSchema: updateCardToolSchema,
      annotations: WRITE,
    },
    async ({
      cardId,
      addChecklistItems: newItems,
      updateChecklistItems,
      addLinks: newLinks,
      addTagIds,
      addAssigneeIds,
      ...fields
    }) => {
      const before = await getCardForClaude(db, cardId);
      if (!before.ok) return fail(before.error);
      if (!before.data) return fail(NO_CARD);
      // Only this card's own checklist items can be changed here.
      const ownItems = new Set(before.data.checklist.map((item) => item.id));
      if (updateChecklistItems?.some((item) => !ownItems.has(item.id))) {
        return fail("Some checklist item ids are not on this card. Read the card again with get_card.");
      }

      const steps: Step[] = [];
      if (Object.keys(fields).length > 0) steps.push(["card details", () => updateCard(db, { id: cardId, ...fields })]);
      if (newItems) steps.push(["new checklist items", () => addChecklistItems(db, cardId, newItems)]);
      for (const item of updateChecklistItems ?? []) {
        steps.push(["checklist item " + item.id, () => updateChecklistItem(db, item)]);
      }
      if (newLinks) {
        steps.push([
          "new links",
          () =>
            addLinks(
              db,
              cardId,
              newLinks.map((link) => ({ url: link.url, label: link.label ?? null })),
            ),
        ]);
      }
      if (addTagIds) steps.push(["tags", () => addTagsToCard(db, cardId, addTagIds)]);
      for (const personId of addAssigneeIds ?? []) {
        steps.push(["assignee " + personId, () => addAssignee(db, cardId, personId)]);
      }

      const failure = await runSteps(steps);
      return failure ? fail(failure) : cardResult(db, cardId);
    },
  );

  server.registerTool(
    "move_card",
    {
      title: "Move card",
      description:
        "Move a card to a column (columnId), to another board's first column (boardId) or to the inbox (inbox: true), at " +
        "the top or bottom. Moving to another board or the inbox removes the card's tags (tags belong to a board); Undo brings them back.",
      inputSchema: moveCardToolSchema,
      annotations: WRITE,
    },
    async ({ cardId, columnId, boardId, position }) => {
      const before = await getCardForClaude(db, cardId);
      if (!before.ok) return fail(before.error);
      if (!before.data) return fail(NO_CARD);

      const target = await destination(db, { columnId, boardId });
      if (!target.ok) return fail(target.error);
      // toIndex past the end = the bottom (the position helper clamps it).
      const moved = await moveCard(db, { id: cardId, ...target.data, toIndex: position === "top" ? 0 : 1000 });
      return moved.ok ? cardResult(db, cardId) : fail(moved.error);
    },
  );

  server.registerTool(
    "remove_from_card",
    {
      title: "Remove from card",
      description:
        "Remove checklist items, links or tags from a card. Only use this after the user has agreed to remove exactly these " +
        "items. Name each by its id AND its current text (checklist), address (link) or name (tag), exactly as get_card " +
        "returned them, so the user sees what is removed when asked to approve; the server refuses if they do not match. " +
        "Each kind is removed in one step and can be undone from the app's Activity page. Cards themselves cannot be deleted.",
      inputSchema: removeFromCardToolSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ cardId, checklistItems, links, tags, assigneeIds }) => {
      const before = await getCardForClaude(db, cardId);
      if (!before.ok) return fail(before.error);
      if (!before.data) return fail(NO_CARD);
      const card = before.data;

      // Everything named must be on this card and still look the same; otherwise nothing is removed.
      const itemText = new Map(card.checklist.map((item) => [item.id, item.text]));
      const linkUrl = new Map(card.links.map((link) => [link.id, link.url]));
      const tagName = new Map(card.tags.map((tag) => [tag.id, tag.name]));
      const mismatch =
        checklistItems?.some((item) => itemText.get(item.id) !== item.text) ||
        links?.some((link) => linkUrl.get(link.id) !== link.url) ||
        tags?.some((tag) => tagName.get(tag.id) !== tag.name);
      if (mismatch) {
        return fail(
          "Some items are not on this card or have changed. Nothing was removed. Read the card again with get_card.",
        );
      }

      const removed = { checklistItems: 0, links: 0, tags: 0, assignees: 0 };
      const steps: Step[] = [];
      if (checklistItems) {
        steps.push([
          "checklist items",
          async () => {
            const result = await removeChecklistItems(
              db,
              cardId,
              checklistItems.map((item) => item.id),
            );
            if (result.ok) removed.checklistItems = result.data;
            return result;
          },
        ]);
      }
      if (links) {
        steps.push([
          "links",
          async () => {
            const result = await removeLinks(
              db,
              cardId,
              links.map((link) => link.id),
            );
            if (result.ok) removed.links = result.data;
            return result;
          },
        ]);
      }
      if (tags) {
        steps.push([
          "tags",
          async () => {
            const result = await removeTagsFromCard(
              db,
              cardId,
              tags.map((tag) => tag.id),
            );
            if (result.ok) removed.tags = result.data;
            return result;
          },
        ]);
      }

      for (const personId of assigneeIds ?? []) {
        steps.push([
          "assignee " + personId,
          async () => {
            const result = await removeAssignee(db, cardId, personId);
            if (result.ok) removed.assignees += 1;
            return result;
          },
        ]);
      }

      const failure = await runSteps(steps);
      return failure ? fail(failure) : cardResult(db, cardId, { removed });
    },
  );
}
