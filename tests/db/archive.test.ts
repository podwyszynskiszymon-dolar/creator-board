import { afterAll, describe, expect, it } from "vitest";

import { asAdmin, asUser, createUser, deleteUser, one, pool, starterBoard, testEmail } from "./helpers";

/**
 * Delete all archived (migration 26) against the TEST project. Made-up users
 * and data only.
 */

const created: string[] = [];
async function newUser(): Promise<string> {
  const id = await createUser();
  created.push(id);
  return id;
}

afterAll(async () => {
  for (const id of created) await deleteUser(id);
  await pool.end();
});

async function addCard(user: string, boardId: string | null, columnId: string | null, title = "Old idea") {
  return asUser(user, (db) =>
    one<{ id: string }>(db, "insert into public.cards (board_id, column_id, title) values ($1, $2, $3) returning id", [
      boardId,
      columnId,
      title,
    ]),
  );
}

const archive = (user: string, table: "cards" | "boards", id: string) =>
  asUser(user, (db) => db.query(`update public.${table} set archived_at = now() where id = $1`, [id]));

const deleteAll = (user: string, actor: "user" | "claude" = "user") =>
  asUser(
    user,
    (db) => one<{ deleted_boards: number; deleted_cards: number }>(db, "select * from public.delete_all_archived()"),
    actor,
  );

const exists = (table: "cards" | "boards", id: string) =>
  asAdmin(async (db) => ((await db.query(`select 1 from public.${table} where id = $1`, [id])).rowCount ?? 0) === 1);

describe("delete_all_archived", () => {
  it("deletes the person's archived boards and cards, keeps everything active, and leaves only minimal history", async () => {
    const user = await newUser();
    const kept = await starterBoard(user, "Game");
    const gone = await starterBoard(user, "Music");
    const keptCard = await addCard(user, kept.boardId, kept.columns[0]!.id, "Still working on it");
    const archivedCard = await addCard(user, kept.boardId, kept.columns[0]!.id, "Shelved");
    const archivedInboxCard = await addCard(user, null, null, "Shelved idea");
    const cardOnGoneBoard = await addCard(user, gone.boardId, gone.columns[0]!.id, "Goes with its board");
    await archive(user, "cards", archivedCard.id);
    await archive(user, "cards", archivedInboxCard.id);
    await archive(user, "boards", gone.boardId);

    // The card on the archived board goes with its board, so it is not counted on its own.
    expect(await deleteAll(user)).toEqual({ deleted_boards: 1, deleted_cards: 2 });

    expect(await exists("boards", gone.boardId)).toBe(false);
    expect(await exists("cards", cardOnGoneBoard.id)).toBe(false);
    expect(await exists("cards", archivedCard.id)).toBe(false);
    expect(await exists("cards", archivedInboxCard.id)).toBe(false);
    expect(await exists("boards", kept.boardId)).toBe(true);
    expect(await exists("cards", keptCard.id)).toBe(true);

    // History of the deleted items is erased; one content-free row per deleted item stays.
    const log = await asAdmin(
      async (db) =>
        (
          await db.query(
            `select entity_type, action, actor_id, before, after from public.activity_log
              where entity_id = any ($1) or card_id = any ($1) or board_id = $2
              order by entity_type`,
            [[archivedCard.id, archivedInboxCard.id, cardOnGoneBoard.id, gone.boardId], gone.boardId],
          )
        ).rows,
    );
    expect(log).toEqual([
      { entity_type: "board", action: "delete", actor_id: user, before: null, after: null },
      { entity_type: "card", action: "delete", actor_id: user, before: null, after: null },
      { entity_type: "card", action: "delete", actor_id: user, before: null, after: null },
    ]);
  });

  it("does nothing (and says so) when the archive is empty", async () => {
    const user = await newUser();
    await starterBoard(user);
    expect(await deleteAll(user)).toEqual({ deleted_boards: 0, deleted_cards: 0 });
  });

  it("never touches other people's archived boards and cards, even on a board shared with you", async () => {
    const owner = await newUser();
    const editor = await newUser();
    const board = await starterBoard(owner, "Game");
    const ownersCard = await addCard(owner, board.boardId, board.columns[0]!.id, "The owner's shelved card");
    await archive(owner, "cards", ownersCard.id);
    const otherBoard = await starterBoard(owner, "Video");
    await archive(owner, "boards", otherBoard.boardId);

    await asUser(owner, (db) =>
      db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, 'editor')", [
        board.boardId,
        testEmail(editor),
      ]),
    );
    const invite = await asUser(editor, (db) => one<{ id: string }>(db, "select id from public.my_invitations()"));
    await asUser(editor, (db) => db.query("select public.accept_invitation($1)", [invite.id]));

    expect(await deleteAll(editor)).toEqual({ deleted_boards: 0, deleted_cards: 0 });
    expect(await exists("cards", ownersCard.id)).toBe(true);
    expect(await exists("boards", otherBoard.boardId)).toBe(true);
  });

  it("refuses Claude and signed-out callers", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    await archive(user, "cards", card.id);

    await expect(deleteAll(user, "claude")).rejects.toThrow(/CB_FORBIDDEN/);
    expect(await exists("cards", card.id)).toBe(true);

    // anon has no execute right on the function at all.
    await expect(
      asAdmin(async (db) => {
        await db.query("begin");
        try {
          await db.query("set local role anon");
          await db.query("select * from public.delete_all_archived()");
        } finally {
          await db.query("rollback");
        }
      }),
    ).rejects.toThrow(/permission denied/);
  });
});
