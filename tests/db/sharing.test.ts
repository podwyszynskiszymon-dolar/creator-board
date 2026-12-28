import { afterAll, describe, expect, it } from "vitest";

import { asAdmin, asUser, asUserTx, createUser, deleteUser, one, pool, starterBoard, testEmail } from "./helpers";

/**
 * Shared boards (migrations 22 and 23) against the TEST project: what an
 * outsider, a viewer, an editor and the owner can do, invitations, undo
 * between people, and assignees. Made-up users and data only.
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

/** Owner invites, the person accepts: the real path (my_invitations + accept_invitation). */
async function share(owner: string, boardId: string, member: string, role: "editor" | "viewer") {
  await asUser(owner, (db) =>
    db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, $3)", [boardId, testEmail(member), role]),
  );
  const invite = await asUser(member, (db) => one<{ id: string }>(db, "select id from public.my_invitations()"));
  await asUser(member, (db) => db.query("select public.accept_invitation($1)", [invite.id]));
}

/** A board of `owner` with one card, shared with an editor and a viewer; plus an outsider. */
async function sharedBoard() {
  const owner = await newUser();
  const editor = await newUser();
  const viewer = await newUser();
  const outsider = await newUser();
  const board = await starterBoard(owner, "Game");
  const card = await asUser(owner, (db) =>
    one<{ id: string }>(db, "insert into public.cards (board_id, column_id, title) values ($1, $2, 'Shared card') returning id", [
      board.boardId,
      board.columns[0]!.id,
    ]),
  );
  await share(owner, board.boardId, editor, "editor");
  await share(owner, board.boardId, viewer, "viewer");
  return { owner, editor, viewer, outsider, board, card };
}

const count = (user: string, sql: string, params: unknown[]) =>
  asUser(user, async (db) => (await db.query(sql, params)).rowCount ?? 0);

describe("roles on a shared board", () => {
  it("an outsider sees nothing; members see the board, its columns and cards", async () => {
    const { editor, viewer, outsider, board, card } = await sharedBoard();
    for (const user of [editor, viewer]) {
      expect(await count(user, "select 1 from public.boards where id = $1", [board.boardId])).toBe(1);
      expect(await count(user, "select 1 from public.board_columns where board_id = $1", [board.boardId])).toBe(5);
      expect(await count(user, "select 1 from public.cards where id = $1", [card.id])).toBe(1);
    }
    expect(await count(outsider, "select 1 from public.boards where id = $1", [board.boardId])).toBe(0);
    expect(await count(outsider, "select 1 from public.cards where id = $1", [card.id])).toBe(0);
    expect(await count(outsider, "select 1 from public.board_members where board_id = $1", [board.boardId])).toBe(0);
  });

  it("a viewer can read but change nothing", async () => {
    const { viewer, board, card } = await sharedBoard();
    await expect(
      asUser(viewer, (db) =>
        db.query("insert into public.cards (board_id, column_id, title) values ($1, $2, 'Nope')", [
          board.boardId,
          board.columns[0]!.id,
        ]),
      ),
    ).rejects.toThrow();
    expect(await count(viewer, "update public.cards set title = 'Changed' where id = $1", [card.id])).toBe(0);
    await expect(
      asUser(viewer, (db) => db.query("insert into public.checklist_items (card_id, text) values ($1, 'x')", [card.id])),
    ).rejects.toThrow();
    await expect(
      asUser(viewer, (db) => db.query("insert into public.card_comments (card_id, body) values ($1, 'Hi')", [card.id])),
    ).rejects.toThrow();
  });

  it("an editor changes cards (stored under the owner) but not the board itself", async () => {
    const { owner, editor, board, card } = await sharedBoard();
    const added = await asUser(editor, (db) =>
      one<{ user_id: string }>(
        db,
        "insert into public.cards (board_id, column_id, title) values ($1, $2, 'By the editor') returning user_id",
        [board.boardId, board.columns[1]!.id],
      ),
    );
    expect(added.user_id).toBe(owner);
    const item = await asUser(editor, (db) =>
      one<{ user_id: string }>(db, "insert into public.checklist_items (card_id, text) values ($1, 'Step') returning user_id", [
        card.id,
      ]),
    );
    expect(item.user_id).toBe(owner);
    expect(await count(editor, "update public.cards set title = 'Edited' where id = $1", [card.id])).toBe(1);

    expect(await count(editor, "update public.boards set name = 'Taken over' where id = $1", [board.boardId])).toBe(0);
    await expect(
      asUser(editor, (db) => db.query("select public.delete_permanently('card', $1)", [card.id])),
    ).rejects.toThrow(/CB_NOT_FOUND/);
    // A shared card cannot move into the editor's own inbox.
    await expect(
      asUser(editor, (db) => db.query("select public.move_card($1, null, null, 1000)", [card.id])),
    ).rejects.toThrow();
  });

  it("removing a member ends their access; members can leave", async () => {
    const { owner, editor, viewer, board, card } = await sharedBoard();
    expect(await count(owner, "delete from public.board_members where board_id = $1 and user_id = $2", [board.boardId, editor])).toBe(1);
    expect(await count(editor, "select 1 from public.cards where id = $1", [card.id])).toBe(0);
    expect(await count(viewer, "delete from public.board_members where board_id = $1 and user_id = $2", [board.boardId, viewer])).toBe(1);
    expect(await count(viewer, "select 1 from public.boards where id = $1", [board.boardId])).toBe(0);
  });

  it("only the owner changes roles, and only the role", async () => {
    const { owner, editor, viewer, outsider, board } = await sharedBoard();
    expect(
      await count(editor, "update public.board_members set role = 'editor' where board_id = $1 and user_id = $2", [board.boardId, viewer]),
    ).toBe(0);
    expect(
      await count(owner, "update public.board_members set role = 'editor' where board_id = $1 and user_id = $2", [board.boardId, viewer]),
    ).toBe(1);
    await expect(
      asUser(owner, (db) =>
        db.query("update public.board_members set user_id = $3 where board_id = $1 and user_id = $2", [board.boardId, viewer, outsider]),
      ),
    ).rejects.toThrow(/CB_FORBIDDEN/);
  });

  it("members see each other's profile, outsiders do not", async () => {
    const { owner, editor, outsider } = await sharedBoard();
    expect(await count(editor, "select display_name from public.profiles where id = $1", [owner])).toBe(1);
    expect(await count(outsider, "select display_name from public.profiles where id = $1", [owner])).toBe(0);
  });
});

describe("invitations", () => {
  it("only the invited address can accept; Claude cannot invite or accept", async () => {
    const owner = await newUser();
    const invited = await newUser();
    const someoneElse = await newUser();
    const board = await starterBoard(owner, "Video");
    await expect(
      asUser(
        owner,
        (db) => db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, 'editor')", [board.boardId, testEmail(invited)]),
        "claude",
      ),
    ).rejects.toThrow();
    await asUser(owner, (db) =>
      db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, 'editor')", [board.boardId, testEmail(invited)]),
    );
    const invite = await asUser(owner, (db) => one<{ id: string }>(db, "select id from public.board_invites where board_id = $1", [board.boardId]));

    expect(await count(someoneElse, "select 1 from public.my_invitations()", [])).toBe(0);
    await expect(asUser(someoneElse, (db) => db.query("select public.accept_invitation($1)", [invite.id]))).rejects.toThrow(/CB_NOT_FOUND/);
    await expect(
      asUser(invited, (db) => db.query("select public.accept_invitation($1)", [invite.id]), "claude"),
    ).rejects.toThrow(/CB_FORBIDDEN/);

    await asUser(invited, (db) => db.query("select public.accept_invitation($1)", [invite.id]));
    expect(await count(invited, "select 1 from public.boards where id = $1", [board.boardId])).toBe(1);
    // Single use: the invitation is gone.
    await expect(asUser(invited, (db) => db.query("select public.accept_invitation($1)", [invite.id]))).rejects.toThrow(/CB_NOT_FOUND/);
  });

  it("refuses expired invitations, inviting yourself, twice, or someone else's board", async () => {
    const owner = await newUser();
    const invited = await newUser();
    const board = await starterBoard(owner, "Music");
    await expect(
      asUser(owner, (db) =>
        db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, 'viewer')", [board.boardId, testEmail(owner)]),
      ),
    ).rejects.toThrow(/CB_INVITE_SELF/);
    await asUser(owner, (db) =>
      db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, 'viewer')", [board.boardId, testEmail(invited)]),
    );
    await expect(
      asUser(owner, (db) =>
        db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, 'viewer')", [board.boardId, testEmail(invited)]),
      ),
    ).rejects.toThrow(/CB_ALREADY_INVITED/);
    await expect(
      asUser(invited, (db) =>
        db.query("insert into public.board_invites (board_id, owner_id, email, role) values ($1, $2, 'x@example.test', 'editor')", [
          board.boardId,
          owner,
        ]),
      ),
    ).rejects.toThrow();

    await asAdmin((db) => db.query("update public.board_invites set expires_at = now() - interval '1 minute' where board_id = $1", [board.boardId]));
    expect(await count(invited, "select 1 from public.my_invitations()", [])).toBe(0);
  });
});

describe("undo between people", () => {
  it("the editor and the owner can undo the editor's change; not after the editor is removed", async () => {
    const { owner, editor, board, card } = await sharedBoard();
    const tx1 = await asUserTx(editor, (db) => db.query("update public.cards set title = 'Edit 1' where id = $1", [card.id]));
    await asUser(editor, (db) => db.query("select public.undo_operation($1)", [tx1]));
    const tx2 = await asUserTx(editor, (db) => db.query("update public.cards set title = 'Edit 2' where id = $1", [card.id]));
    await asUser(owner, (db) => db.query("select public.undo_operation($1)", [tx2]));
    const title = await asAdmin((db) => one<{ title: string }>(db, "select title from public.cards where id = $1", [card.id]));
    expect(title.title).toBe("Shared card");

    const tx3 = await asUserTx(editor, (db) => db.query("update public.cards set title = 'Edit 3' where id = $1", [card.id]));
    await asUser(owner, (db) => db.query("delete from public.board_members where board_id = $1 and user_id = $2", [board.boardId, editor]));
    await expect(asUser(editor, (db) => db.query("select public.undo_operation($1)", [tx3]))).rejects.toThrow();
  });

  it("a viewer cannot undo anything on the board", async () => {
    const { owner, viewer, card } = await sharedBoard();
    const tx = await asUserTx(owner, (db) => db.query("update public.cards set title = 'Owner edit' where id = $1", [card.id]));
    await expect(asUser(viewer, (db) => db.query("select public.undo_operation($1)", [tx]))).rejects.toThrow(/CB_NOT_FOUND/);
  });

  it("members see the board's history, outsiders do not", async () => {
    const { editor, outsider, board, card } = await sharedBoard();
    await asUser(editor, (db) => db.query("update public.cards set title = 'Seen' where id = $1", [card.id]));
    const seen = await asUser(editor, (db) => db.query("select actor_id from public.activity_feed(null, null, 10, $1)", [card.id]));
    expect(seen.rows[0]?.actor_id).toBe(editor);
    expect(await count(outsider, "select 1 from public.activity_log where board_id = $1", [board.boardId])).toBe(0);
  });

  it("filters the history by person: yours, others (Claude for them too) and Claude (migration 27)", async () => {
    const { owner, editor, card } = await sharedBoard();
    const ownerEdit = await asUserTx(owner, (db) => db.query("update public.cards set title = 'By the owner' where id = $1", [card.id]));
    const editorEdit = await asUserTx(editor, (db) => db.query("update public.cards set title = 'By the editor' where id = $1", [card.id]));
    const claudeForEditor = await asUserTx(
      editor,
      (db) => db.query("update public.cards set title = 'By Claude for the editor' where id = $1", [card.id]),
      "claude",
    );
    const txs = (args: string) =>
      asUser(owner, async (db) =>
        (await db.query<{ tx_id: string }>(`select tx_id from public.activity_feed(${args})`, [card.id])).rows.map((row) => row.tx_id),
      );

    const yours = await txs("p_card_id => $1, p_actor => 'user', p_who => 'me'");
    expect(yours).toContain(ownerEdit);
    expect(yours).not.toContain(editorEdit);
    expect(yours).not.toContain(claudeForEditor);

    expect(await txs("p_card_id => $1, p_who => 'others'")).toEqual([claudeForEditor, editorEdit]);
    expect(await txs("p_card_id => $1, p_actor => 'claude'")).toEqual([claudeForEditor]);
    expect(await txs("p_card_id => $1, p_who => 'nobody'")).toEqual([]);
  });
});

describe("assignees", () => {
  it("only people on the board, at most 5; leaving and moving the card remove them", async () => {
    const { owner, editor, viewer, outsider, board, card } = await sharedBoard();
    const assign = (by: string, who: string) =>
      asUser(by, (db) =>
        db.query("insert into public.card_assignees (card_id, board_id, assignee_id) values ($1, $2, $3)", [card.id, board.boardId, who]),
      );
    await assign(editor, owner);
    await assign(editor, viewer);
    await expect(assign(editor, outsider)).rejects.toThrow(/CB_NOT_ON_BOARD/);
    await expect(assign(viewer, viewer)).rejects.toThrow();

    await asUser(owner, (db) => db.query("delete from public.board_members where board_id = $1 and user_id = $2", [board.boardId, viewer]));
    const left = await asAdmin((db) => db.query("select assignee_id from public.card_assignees where card_id = $1", [card.id]));
    expect(left.rows.map((row: { assignee_id: string }) => row.assignee_id)).toEqual([owner]);

    const music = await starterBoard(owner, "Music");
    await asUser(owner, (db) => db.query("select public.move_card($1, $2, $3, 1000)", [card.id, music.boardId, music.columns[0]!.id]));
    const after = await asAdmin((db) => db.query("select 1 from public.card_assignees where card_id = $1", [card.id]));
    expect(after.rowCount).toBe(0);
  });
});
