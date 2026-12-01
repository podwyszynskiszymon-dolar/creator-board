import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";

import {
  createBoardToolSchema,
  createColumnToolSchema,
  createTagToolSchema,
  updateBoardToolSchema,
  updateColumnToolSchema,
  updateTagToolSchema,
} from "@/lib/schemas/mcp-boards";
import type { Db } from "@/server/services/boards";
import { createBoard, isActiveBoard, listBoardOverview, updateBoard } from "@/server/services/boards";
import { boardOfColumn } from "@/server/services/cards";
import { createColumn, reorderColumn, updateColumn } from "@/server/services/columns";
import { boardOfTag, createTag, updateTag } from "@/server/services/tags";

import { fail, ok } from "../result";
import { runSteps, type Step } from "../steps";

/**
 * Board, column and tag tools. Same services as Board settings, run as the
 * user (row-level security, limits, activity log as Claude, Undo, write limit).
 * They only act on ACTIVE boards. None of them deletes or archives anything.
 * Every tool answers with the affected board as list_boards shows it.
 */

const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const NO_BOARD = "No active board with this id. Use an id from list_boards.";

async function boardResult(db: Db, boardId: string): Promise<CallToolResult> {
  const overview = await listBoardOverview(db);
  if (!overview.ok) return fail(overview.error);
  const board = overview.data.boards.find((b) => b.id === boardId);
  return board ? ok({ board }) : fail(NO_BOARD);
}

export function registerWriteBoards(server: McpServer, db: Db) {
  server.registerTool(
    "create_board",
    {
      title: "Create board",
      description:
        "Create a new board with the five starting columns (Idea, To do, In progress, Review, Done). At most 20 boards " +
        "(archived ones count). Colors and icons must come from the allowed lists.",
      inputSchema: createBoardToolSchema,
      annotations: WRITE,
    },
    async (input) => {
      const created = await createBoard(db, input);
      return created.ok ? boardResult(db, created.data.id) : fail(created.error);
    },
  );

  server.registerTool(
    "update_board",
    {
      title: "Update board",
      description: "Rename a board or change its color or icon.",
      inputSchema: updateBoardToolSchema,
      annotations: WRITE,
    },
    async ({ boardId, ...changes }) => {
      const active = await isActiveBoard(db, boardId);
      if (!active.ok) return fail(active.error);
      if (!active.data) return fail(NO_BOARD);
      const updated = await updateBoard(db, { id: boardId, ...changes });
      return updated.ok ? boardResult(db, boardId) : fail(updated.error);
    },
  );

  server.registerTool(
    "create_column",
    {
      title: "Create column",
      description:
        "Add a column to a board, at the end or at a given place (0 = first). A board has at most 12 columns.",
      inputSchema: createColumnToolSchema,
      annotations: WRITE,
    },
    async ({ boardId, name, color, position }) => {
      const active = await isActiveBoard(db, boardId);
      if (!active.ok) return fail(active.error);
      if (!active.data) return fail(NO_BOARD);

      let columnId = "";
      const steps: Step[] = [
        [
          "the new column",
          async () => {
            const created = await createColumn(db, { boardId, name });
            if (created.ok) columnId = created.data.id;
            return created;
          },
        ],
      ];
      if (color !== undefined) steps.push(["its color", () => updateColumn(db, { id: columnId, color })]);
      if (position !== undefined)
        steps.push(["its place", () => reorderColumn(db, { id: columnId, toIndex: position })]);

      const failure = await runSteps(steps);
      return failure ? fail(failure) : boardResult(db, boardId);
    },
  );

  server.registerTool(
    "update_column",
    {
      title: "Update column",
      description: "Rename a column, change or remove its color (null), or move it to another place (0 = first).",
      inputSchema: updateColumnToolSchema,
      annotations: WRITE,
    },
    async ({ columnId, position, ...changes }) => {
      const board = await boardOfColumn(db, columnId);
      if (!board.ok) return fail(board.error);
      if (!board.data) return fail("No such column on an active board. Use an id from list_boards.");
      const boardId = board.data;

      const steps: Step[] = [];
      if (Object.keys(changes).length > 0)
        steps.push(["name/color", () => updateColumn(db, { id: columnId, ...changes })]);
      if (position !== undefined) steps.push(["place", () => reorderColumn(db, { id: columnId, toIndex: position })]);

      const failure = await runSteps(steps);
      return failure ? fail(failure) : boardResult(db, boardId);
    },
  );

  server.registerTool(
    "create_tag",
    {
      title: "Create tag",
      description: "Create a tag on a board (name unique on that board, any case). At most 30 tags per board.",
      inputSchema: createTagToolSchema,
      annotations: WRITE,
    },
    async (input) => {
      const active = await isActiveBoard(db, input.boardId);
      if (!active.ok) return fail(active.error);
      if (!active.data) return fail(NO_BOARD);
      const created = await createTag(db, input);
      return created.ok ? boardResult(db, input.boardId) : fail(created.error);
    },
  );

  server.registerTool(
    "update_tag",
    {
      title: "Update tag",
      description: "Rename a tag or change its color. The change shows on every card that has the tag.",
      inputSchema: updateTagToolSchema,
      annotations: WRITE,
    },
    async ({ tagId, ...changes }) => {
      const board = await boardOfTag(db, tagId);
      if (!board.ok) return fail(board.error);
      if (!board.data) return fail("No such tag on an active board. Use an id from list_boards.");
      const updated = await updateTag(db, { id: tagId, ...changes });
      return updated.ok ? boardResult(db, board.data) : fail(updated.error);
    },
  );
}
