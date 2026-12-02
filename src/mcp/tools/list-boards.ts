import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import type { Db } from "@/server/services/boards";
import { listBoardOverview } from "@/server/services/boards";

import { fail, ok } from "../result";

const outputSchema = z.object({
  boards: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      color: z.string(),
      icon: z.string(),
      columns: z.array(z.object({ id: z.string(), name: z.string(), color: z.string().nullable(), cardCount: z.number() })),
      tags: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
    }),
  ),
  inboxCount: z.number(),
});

/** list_boards: the map Claude starts from (ids and names of boards, columns and tags). */
export function registerListBoards(server: McpServer, db: Db) {
  server.registerTool(
    "list_boards",
    {
      title: "List boards",
      description:
        "List the user's active boards, each with its columns in order (with how many active cards each holds) and its tags, " +
        "plus how many cards are in the inbox. Call this first: other tools take the ids it returns.",
      // No arguments; any argument sent is refused (strict object).
      inputSchema: z.strictObject({}),
      outputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const result = await listBoardOverview(db);
      return result.ok ? ok(result.data) : fail(result.error);
    },
  );
}
