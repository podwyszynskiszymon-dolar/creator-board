import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createMcpDb } from "@/mcp/auth";
import { loadBoardExport, loadCardExport } from "@/server/services/item-export";

import { deleteUser, pool } from "../db/helpers";

import { callTool, createSignedInUser, type TestUser } from "./helpers";

/**
 * Exporting one board or card (src/server/services/item-export.ts), with real
 * logins against the TEST project: the owner gets everything, anyone else
 * gets "not found". (Lives with the MCP tests because they already sign in
 * real test users.) Made-up data only.
 */

let owner: TestUser;
let stranger: TestUser;

beforeAll(async () => {
  owner = await createSignedInUser();
  stranger = await createSignedInUser();
});

afterAll(async () => {
  for (const user of [owner, stranger]) if (user) await deleteUser(user.id);
  await pool.end();
});

describe("board and card export", () => {
  it("exports the owner's board with its cards, and nothing for anyone else", async () => {
    const created = await callTool(owner, "create_board", { name: "Export test" });
    if (!created.ok) throw new Error(created.error);
    const board = created.data.board as { id: string };
    const card = await callTool(owner, "create_card", {
      boardId: board.id,
      title: "Exported card",
    });
    if (!card.ok) throw new Error(card.error);
    const cardId = (card.data.card as { id: string }).id;

    const mine = await loadBoardExport(createMcpDb(owner.token), board.id, { id: owner.id, email: owner.email });
    expect(mine.ok && mine.data?.columns[0]?.cards.map((c) => c.title)).toEqual(["Exported card"]);
    expect(mine.ok && mine.data?.columns[0]?.cards[0]?.ref).toMatch(/^EXP-\d{3}$/);

    const theirs = await loadBoardExport(createMcpDb(stranger.token), board.id, { id: stranger.id, email: stranger.email });
    expect(theirs).toEqual({ ok: true, data: null });
    const theirCard = await loadCardExport(createMcpDb(stranger.token), cardId, { id: stranger.id, email: stranger.email });
    expect(theirCard).toEqual({ ok: true, data: null });

    const myCard = await loadCardExport(createMcpDb(owner.token), cardId, { id: owner.id, email: owner.email });
    expect(myCard.ok && myCard.data?.boardName).toBe("Export test");
  });
});
