import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import type { Db } from "@/server/services/boards";
import { listBoardOverview } from "@/server/services/boards";
import { teamsOfBoards } from "@/server/services/members";

import { fail, ok } from "../result";

const roleSchema = z.enum(["owner", "editor", "viewer"]);

const outputSchema = z.object({
  boards: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      color: z.string(),
      icon: z.string(),
      shared: z.boolean(),
      yourRole: roleSchema,
      people: z.array(z.object({ id: z.string(), name: z.string(), role: roleSchema })),
      columns: z.array(z.object({ id: z.string(), name: z.string(), color: z.string().nullable(), cardCount: z.number() })),
      tags: z.array(z.object({ id: z.string(), name: z.string(), color: z.string() })),
    }),
  ),
  inboxCount: z.number(),
});

/** list_boards: the map Claude starts from (ids and names of boards, columns, tags and people). */
export function registerListBoards(server: McpServer, db: Db, userId: string) {
  server.registerTool(
    "list_boards",
    {
      title: "List boards",
      description:
        "List the user's active boards, and boards others shared with them, each with its columns in order (with how many " +
        "active cards each holds), its tags, and the people on it (id, name, role). yourRole says what the user may do: " +
        "'viewer' boards are read-only. Also returns how many cards are in the inbox. Call this first: other tools take " +
        "the ids it returns (people ids are used to assign cards).",
      // No arguments; any argument sent is refused (strict object).
      inputSchema: z.strictObject({}),
      outputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const result = await listBoardOverview(db);
      if (!result.ok) return fail(result.error);
      const teams = await teamsOfBoards(db, result.data.boards, userId);
      if (!teams.ok) return fail(teams.error);
      return ok({
        boards: result.data.boards.map(({ ownerId, ...board }) => {
          const team = teams.data.get(board.id);
          return {
            ...board,
            shared: ownerId !== userId,
            yourRole: team?.yourRole ?? "viewer",
            people: team?.people ?? [],
          };
        }),
        inboxCount: result.data.inboxCount,
      });
    },
  );
}
