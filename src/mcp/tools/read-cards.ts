import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { idSchema } from "@/lib/schemas/boards";
import { cardSearchSchema } from "@/lib/schemas/card-search";
import type { Db } from "@/server/services/boards";
import { getCardForClaude, searchCards } from "@/server/services/cards";

import { fail, ok } from "../result";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

/** search_cards and get_card: the read tools for cards. */
export function registerReadCards(server: McpServer, db: Db) {
  server.registerTool(
    "search_cards",
    {
      title: "Search cards",
      description:
        "Find active cards on all boards and in the inbox (or on one board) by text, column, priority, tags, blocked state " +
        "or due date. All filters are optional and combine with AND; with no filters it returns the most recently changed " +
        "cards. Results are short: use get_card for a card's description, checklist and links. 'more: true' means there are " +
        "more matches than returned.",
      inputSchema: cardSearchSchema,
      annotations: READ_ONLY,
    },
    async (filters) => {
      const today = new Date().toISOString().slice(0, 10); // UTC, as the tool description says
      const result = await searchCards(db, filters, today);
      return result.ok ? ok(result.data) : fail(result.error);
    },
  );

  server.registerTool(
    "get_card",
    {
      title: "Get card",
      description:
        "Return one active card in full: title, description, board, column, priority, due date, estimate (minutes), " +
        "blocked reason, tags, checklist items and links (each with an id, for later changes), how many attachments it has, " +
        "its assignees (person ids, names in list_boards), its comments (oldest first; writtenBy is \"user\" or \"Claude\") " +
        "and tracked time (total minutes, whether a timer is running, the 10 newest entries). Time can only be read here.",
      inputSchema: z.strictObject({ cardId: idSchema.describe("The card's id (from search_cards).") }),
      annotations: READ_ONLY,
    },
    async ({ cardId }) => {
      const result = await getCardForClaude(db, cardId);
      if (!result.ok) return fail(result.error);
      // Another user's card looks exactly like a missing one (row-level security).
      if (!result.data) return fail("No active card with this id. It may be archived, deleted, or the id is wrong.");
      return ok({ card: result.data });
    },
  );
}
