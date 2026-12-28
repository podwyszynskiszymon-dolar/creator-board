import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { containsPattern } from "@/lib/board-filters";

import { asAdmin, asUser, asUserTx, createUser, deleteUser, one, pool, starterBoard } from "./helpers";

/**
 * Checks every database rule from PLAN.md Phase 1 against the TEST project.
 * Each test user is created fresh and deleted at the end.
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

async function addCard(userId: string, boardId: string | null, columnId: string | null, title = "Card") {
  return asUser(userId, (db) =>
    one<{ id: string }>(db, "insert into public.cards (board_id, column_id, title) values ($1, $2, $3) returning id", [
      boardId,
      columnId,
      title,
    ]),
  );
}

describe("new user setup", () => {
  it("creates only a profile: no boards, no columns, no activity (migration 28)", async () => {
    const user = await createUser({ starterBoards: false });
    created.push(user);
    const result = await asUser(user, async (db) => ({
      profiles: (await db.query("select 1 from public.profiles")).rowCount,
      boards: (await db.query("select 1 from public.boards")).rowCount,
      columns: (await db.query("select 1 from public.board_columns")).rowCount,
      activity: (await db.query("select 1 from public.activity_log")).rowCount,
    }));
    expect(result).toEqual({ profiles: 1, boards: 0, columns: 0, activity: 0 });
  });

  it("test users still get the Game, Video, Music fixture boards with 5 columns each, without activity", async () => {
    const user = await newUser();
    const result = await asUser(user, async (db) => ({
      boards: (await db.query("select name from public.boards order by position")).rows.map((r) => r.name),
      columns: (await db.query("select board_id, count(*)::int as n from public.board_columns group by board_id")).rows,
      activity: (await db.query("select 1 from public.activity_log")).rowCount,
    }));
    expect(result.boards).toEqual(["Game", "Video", "Music"]);
    expect(result.columns.map((c) => c.n)).toEqual([5, 5, 5]);
    expect(result.activity).toBe(0);
  });
});

describe("board search", () => {
  let user: string;
  let boardId: string;

  /** The title query of searchBoardCardIds, with the pattern built by the app's own containsPattern. */
  const searchTitles = (text: string) =>
    asUser(user, async (db) => {
      const { rows } = await db.query<{ title: string }>(
        "select title from public.cards where board_id = $1 and archived_at is null and title ilike $2 order by title",
        [boardId, containsPattern(text)],
      );
      return rows.map((row) => row.title);
    });

  beforeAll(async () => {
    user = await newUser();
    const board = await starterBoard(user);
    boardId = board.boardId;
    const column = board.columns[0]!.id; // the starter board always has 5 columns
    for (const title of ["100% done", "a_b plan", "axb sketch", "Old idea"])
      await addCard(user, boardId, column, title);
    await asUser(user, (db) => db.query("update public.cards set archived_at = now() where title = 'Old idea'"));
  });

  it("treats % and _ as plain characters, not wildcards", async () => {
    expect(await searchTitles("%")).toEqual(["100% done"]); // unescaped, "%" would match every card
    expect(await searchTitles("a_b")).toEqual(["a_b plan"]); // unescaped, "_" would also match "axb sketch"
  });

  it("ignores case and never finds archived cards", async () => {
    expect(await searchTitles("PLAN")).toEqual(["a_b plan"]);
    expect(await searchTitles("old idea")).toEqual([]);
  });
});

describe("row-level security", () => {
  let a: string;
  let b: string;
  let aBoard: string;
  let aCard: string;
  let aTx: string;

  beforeAll(async () => {
    a = await newUser();
    b = await newUser();
    const { boardId, columns } = await starterBoard(a);
    aBoard = boardId;
    aTx = await asUserTx(a, async (db) => {
      aCard = (
        await one<{ id: string }>(
          db,
          "insert into public.cards (board_id, column_id, title) values ($1, $2, 'Secret') returning id",
          [boardId, columns[0]!.id],
        )
      ).id;
      const tag = await one<{ id: string }>(
        db,
        "insert into public.tags (board_id, name) values ($1, 'combat') returning id",
        [boardId],
      );
      await db.query("insert into public.card_tags (card_id, tag_id, board_id) values ($1, $2, $3)", [
        aCard,
        tag.id,
        boardId,
      ]);
      await db.query("insert into public.checklist_items (card_id, text) values ($1, 'step')", [aCard]);
      await db.query("insert into public.card_links (card_id, url) values ($1, 'https://example.com')", [aCard]);
    });
  });

  it("hides every table's rows from another user", async () => {
    const counts = await asUser(b, async (db) => {
      const out: Record<string, number> = {};
      for (const t of [
        "boards",
        "board_columns",
        "tags",
        "cards",
        "card_tags",
        "checklist_items",
        "card_links",
        "activity_log",
      ]) {
        const { rows } = await db.query(`select count(*)::int as n from public.${t} where user_id = $1`, [a]);
        out[t] = rows[0].n;
      }
      out.profiles = (await db.query("select 1 from public.profiles where id = $1", [a])).rowCount ?? 0;
      return out;
    });
    expect(Object.values(counts).every((n) => n === 0)).toBe(true);
  });

  it("board search (the same queries as searchBoardCardIds) never finds another user's cards", async () => {
    // Title, description and checklist text, like the service does through the REST API.
    const search = (userId: string) =>
      asUser(userId, async (db) => {
        const byTitle = await db.query(
          "select id from public.cards where board_id = $1 and archived_at is null and title ilike '%secret%'",
          [aBoard],
        );
        const byChecklist = await db.query(
          `select ci.card_id from public.checklist_items ci join public.cards c on c.id = ci.card_id
            where c.board_id = $1 and c.archived_at is null and ci.text ilike '%step%'`,
          [aBoard],
        );
        return byTitle.rowCount! + byChecklist.rowCount!; // rowCount is always set for a SELECT
      });
    expect(await search(a)).toBe(2); // the owner finds the card by title and by checklist text
    expect(await search(b)).toBe(0); // another user finds nothing, even knowing the board id
  });

  it("does not let another user change, add to or undo someone else's data", async () => {
    const updated = await asUser(b, (db) =>
      db.query("update public.cards set title = 'hacked' where id = $1", [aCard]),
    );
    expect(updated.rowCount).toBe(0);
    await expect(
      asUser(b, (db) => db.query("insert into public.board_columns (board_id, name) values ($1, 'x')", [aBoard])),
    ).rejects.toThrow();
    await expect(asUser(b, (db) => db.query("select public.undo_operation($1)", [aTx]))).rejects.toThrow(
      /CB_NOT_FOUND/,
    );
  });

  it("gives signed-out visitors no access at all", async () => {
    const db = await pool.connect();
    try {
      await db.query("begin");
      await db.query("set local role anon");
      await expect(db.query("select * from public.cards")).rejects.toThrow(/permission denied/);
    } finally {
      await db.query("rollback");
      db.release();
    }
  });

  it("does not allow writing the activity log or deleting boards and cards directly", async () => {
    await expect(
      asUser(a, (db) =>
        db.query(
          `insert into public.activity_log (user_id, tx_id, entity_type, entity_id, actor, action)
           values ($1, 1, 'card', $2, 'user', 'insert')`,
          [a, aCard],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    const deleted = await asUser(a, (db) => db.query("delete from public.cards where id = $1", [aCard]));
    expect(deleted.rowCount).toBe(0);
  });
});

describe("data consistency", () => {
  let user: string;
  let game: Awaited<ReturnType<typeof starterBoard>>;
  let music: Awaited<ReturnType<typeof starterBoard>>;

  beforeAll(async () => {
    user = await newUser();
    game = await starterBoard(user, "Game");
    music = await starterBoard(user, "Music");
  });

  it("refuses a tag from another board on a card", async () => {
    const card = await addCard(user, game.boardId, game.columns[0]!.id);
    const musicTag = await asUser(user, (db) =>
      one<{ id: string }>(db, "insert into public.tags (board_id, name) values ($1, 'mix') returning id", [
        music.boardId,
      ]),
    );
    await expect(
      asUser(user, (db) =>
        db.query("insert into public.card_tags (card_id, tag_id, board_id) values ($1, $2, $3)", [
          card.id,
          musicTag.id,
          game.boardId,
        ]),
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("refuses a column from another board, and a board without a column", async () => {
    await expect(addCard(user, game.boardId, music.columns[0]!.id)).rejects.toThrow(/foreign key/);
    await expect(addCard(user, game.boardId, null)).rejects.toThrow(/cards_inbox_or_column/);
  });

  it("only accepts http and https links", async () => {
    const card = await addCard(user, null, null);
    await expect(
      asUser(user, (db) =>
        db.query("insert into public.card_links (card_id, url) values ($1, 'javascript:alert(1)')", [card.id]),
      ),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("limits", () => {
  it("allows 20 boards and refuses the 21st", async () => {
    const user = await newUser(); // starts with 3
    await asUser(user, (db) =>
      db.query("insert into public.boards (name) select 'B' || g from generate_series(1, 17) g"),
    );
    await expect(
      asUser(user, (db) => db.query("insert into public.boards (name) values ('one too many')")),
    ).rejects.toThrow(/CB_LIMIT_BOARDS/);
  });

  it("enforces columns (12), tags (30), checklist items (20) and links (10)", async () => {
    const user = await newUser();
    const { boardId } = await starterBoard(user);
    const card = await addCard(user, null, null);

    await asUser(user, (db) =>
      db.query("insert into public.board_columns (board_id, name) select $1, 'C' || g from generate_series(1, 7) g", [
        boardId,
      ]),
    );
    await expect(
      asUser(user, (db) =>
        db.query("insert into public.board_columns (board_id, name) values ($1, 'extra')", [boardId]),
      ),
    ).rejects.toThrow(/CB_LIMIT_COLUMNS/);

    await asUser(user, (db) =>
      db.query("insert into public.tags (board_id, name) select $1, 'T' || g from generate_series(1, 30) g", [boardId]),
    );
    await expect(
      asUser(user, (db) => db.query("insert into public.tags (board_id, name) values ($1, 'extra')", [boardId])),
    ).rejects.toThrow(/CB_LIMIT_TAGS/);

    await asUser(user, (db) =>
      db.query("insert into public.checklist_items (card_id, text) select $1, 'I' || g from generate_series(1, 20) g", [
        card.id,
      ]),
    );
    await expect(
      asUser(user, (db) =>
        db.query("insert into public.checklist_items (card_id, text) values ($1, 'extra')", [card.id]),
      ),
    ).rejects.toThrow(/CB_LIMIT_CHECKLIST/);

    await asUser(user, (db) =>
      db.query(
        "insert into public.card_links (card_id, url) select $1, 'https://e.com/' || g from generate_series(1, 10) g",
        [card.id],
      ),
    );
    await expect(
      asUser(user, (db) =>
        db.query("insert into public.card_links (card_id, url) values ($1, 'https://e.com/x')", [card.id]),
      ),
    ).rejects.toThrow(/CB_LIMIT_LINKS/);
  });

  it("enforces 200 inbox cards and 500 cards per board", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);

    await asUser(user, (db) =>
      db.query("insert into public.cards (title) select 'I' || g from generate_series(1, 200) g"),
    );
    await expect(addCard(user, null, null)).rejects.toThrow(/CB_LIMIT_INBOX/);

    await asUser(user, (db) =>
      db.query(
        "insert into public.cards (board_id, column_id, title) select $1, $2, 'C' || g from generate_series(1, 500) g",
        [boardId, columns[0]!.id],
      ),
    );
    await expect(addCard(user, boardId, columns[0]!.id)).rejects.toThrow(/CB_LIMIT_CARDS/);
  });
});

describe("removing columns", () => {
  it("refuses a column with cards, refuses going below 2 columns, allows an empty one", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    await addCard(user, boardId, columns[0]!.id);

    const remove = (id: string) =>
      asUser(user, (db) => db.query("delete from public.board_columns where id = $1", [id]));

    await expect(remove(columns[0]!.id)).rejects.toThrow(/CB_COLUMN_NOT_EMPTY/);
    await remove(columns[4]!.id);
    await remove(columns[3]!.id);
    await remove(columns[2]!.id);
    await expect(remove(columns[1]!.id)).rejects.toThrow(/CB_MIN_COLUMNS/);
  });
});

describe("activity log and undo", () => {
  let user: string;
  let game: Awaited<ReturnType<typeof starterBoard>>;
  let video: Awaited<ReturnType<typeof starterBoard>>;
  let cardId: string;
  let tagId: string;

  beforeAll(async () => {
    user = await newUser();
    game = await starterBoard(user, "Game");
    video = await starterBoard(user, "Video");
    cardId = (await addCard(user, game.boardId, game.columns[0]!.id, "Boss fight")).id;
    tagId = (
      await asUser(user, (db) =>
        one<{ id: string }>(db, "insert into public.tags (board_id, name) values ($1, 'combat') returning id", [
          game.boardId,
        ]),
      )
    ).id;
    await asUser(user, (db) =>
      db.query("insert into public.card_tags (card_id, tag_id, board_id) values ($1, $2, $3)", [
        cardId,
        tagId,
        game.boardId,
      ]),
    );
  });

  it("logs a move to another board as one entry, and undo restores board, column and tag", async () => {
    const tx = await asUserTx(user, (db) =>
      db.query("select public.move_card($1, $2, $3, 500)", [cardId, video.boardId, video.columns[1]!.id]),
    );

    const entries = await asAdmin((db) =>
      db.query("select entity_type, action, actor from public.activity_log where tx_id = $1 order by id", [tx]),
    );
    expect(entries.rows).toEqual([
      { entity_type: "card_tag", action: "delete", actor: "user" },
      { entity_type: "card", action: "update", actor: "user" },
    ]);

    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));

    const after = await asUser(user, async (db) => ({
      card: await one<{ board_id: string; column_id: string }>(
        db,
        "select board_id, column_id from public.cards where id = $1",
        [cardId],
      ),
      tags: (await db.query("select tag_id from public.card_tags where card_id = $1", [cardId])).rows,
    }));
    expect(after.card).toEqual({ board_id: game.boardId, column_id: game.columns[0]!.id });
    expect(after.tags).toEqual([{ tag_id: tagId }]);

    await expect(asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]))).rejects.toThrow(
      /CB_ALREADY_UNDONE/,
    );
  });

  it("refuses to undo a change when the item changed since", async () => {
    const first = await asUserTx(user, (db) =>
      db.query("update public.cards set title = 'v2' where id = $1", [cardId]),
    );
    await asUserTx(user, (db) => db.query("update public.cards set title = 'v3' where id = $1", [cardId]));
    await expect(asUser(user, (db) => db.query("select public.undo_operation($1)", [first]))).rejects.toThrow(
      /CB_UNDO_CONFLICT/,
    );
  });

  it("refuses to undo an undo", async () => {
    const change = await asUserTx(user, (db) =>
      db.query("update public.cards set priority = 'high' where id = $1", [cardId]),
    );
    await asUser(user, (db) => db.query("select public.undo_operation($1)", [change]));
    const undoTx = await asAdmin((db) =>
      one<{ tx: string }>(db, "select tx_id::text as tx from public.activity_log where undo_of_tx = $1 limit 1", [
        change,
      ]),
    );
    await expect(asUser(user, (db) => db.query("select public.undo_operation($1)", [undoTx.tx]))).rejects.toThrow(
      /CB_UNDO_NOT_ALLOWED/,
    );
  });

  it("refuses to undo creating a card that has gained a checklist since", async () => {
    const createTx = await asUserTx(user, (db) => db.query("insert into public.cards (title) values ('Inbox idea')"));
    const idea = await asAdmin((db) =>
      one<{ id: string }>(db, "select entity_id as id from public.activity_log where tx_id = $1", [createTx]),
    );
    await asUser(user, (db) =>
      db.query("insert into public.checklist_items (card_id, text) values ($1, 'later work')", [idea.id]),
    );
    await expect(asUser(user, (db) => db.query("select public.undo_operation($1)", [createTx]))).rejects.toThrow(
      /CB_UNDO_CONFLICT/,
    );
  });
});

describe("removing a tag", () => {
  it("removes it from cards too, and undo restores both", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const card = await addCard(user, boardId, columns[0]!.id);
    const tag = await asUser(user, (db) =>
      one<{ id: string }>(db, "insert into public.tags (board_id, name) values ($1, 'combat') returning id", [boardId]),
    );
    await asUser(user, (db) =>
      db.query("insert into public.card_tags (card_id, tag_id, board_id) values ($1, $2, $3)", [
        card.id,
        tag.id,
        boardId,
      ]),
    );

    const tx = await asUserTx(user, (db) => db.query("delete from public.tags where id = $1", [tag.id]));
    const afterDelete = await asAdmin((db) => db.query("select 1 from public.card_tags where card_id = $1", [card.id]));
    expect(afterDelete.rowCount).toBe(0);

    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));
    const restored = await asUser(user, async (db) => ({
      tag: (await db.query("select name from public.tags where id = $1", [tag.id])).rows,
      onCard: (await db.query("select tag_id from public.card_tags where card_id = $1", [card.id])).rows,
    }));
    expect(restored.tag).toEqual([{ name: "combat" }]);
    expect(restored.onCard).toEqual([{ tag_id: tag.id }]);
  });
});

describe("deleting a column that has cards", () => {
  it("moves the cards to another column, deletes the column, and undo restores both", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const [idea, todo] = [columns[0]!, columns[1]!];
    const a = await addCard(user, boardId, idea.id, "A");
    const b = await addCard(user, boardId, idea.id, "B");
    await addCard(user, boardId, todo.id, "Already in To do");

    const tx = await asUserTx(user, (db) =>
      db.query("select public.delete_column_moving_cards($1, $2)", [idea.id, todo.id]),
    );
    const moved = await asAdmin((db) =>
      db.query("select title from public.cards where column_id = $1 order by position", [todo.id]),
    );
    expect(moved.rows.map((r) => r.title)).toEqual(["Already in To do", "A", "B"]);
    expect(
      (await asAdmin((db) => db.query("select 1 from public.board_columns where id = $1", [idea.id]))).rowCount,
    ).toBe(0);

    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));
    const back = await asAdmin((db) =>
      db.query("select id from public.cards where column_id = $1 order by position", [idea.id]),
    );
    // Both test cards were created with the same position, so compare as a set.
    expect(back.rows.map((r) => r.id).sort()).toEqual([a.id, b.id].sort());
  });

  it("refuses a target column on another board", async () => {
    const user = await newUser();
    const game = await starterBoard(user, "Game");
    const music = await starterBoard(user, "Music");
    await expect(
      asUser(user, (db) =>
        db.query("select public.delete_column_moving_cards($1, $2)", [game.columns[0]!.id, music.columns[0]!.id]),
      ),
    ).rejects.toThrow(/CB_INVALID_MOVE/);
  });
});

describe("card attachments", () => {
  /** Pretends a file was uploaded: Supabase Storage keeps one row per file in storage.objects. */
  async function fakeUpload(owner: string, path: string, size: number) {
    await asAdmin((db) =>
      db.query(
        "insert into storage.objects (bucket_id, name, owner, metadata) values ('card-photos', $1, $2, $3)",
        [path, owner, JSON.stringify({ size, mimetype: path.endsWith(".pdf") ? "application/pdf" : "image/webp" })],
      ),
    );
  }

  async function addPhoto(user: string, cardId: string, n: number, upload = true) {
    const path = `${user}/${cardId}/p${n}.webp`;
    const thumb = `${user}/${cardId}/p${n}_thumb.webp`;
    if (upload) {
      await fakeUpload(user, path, 1000);
      await fakeUpload(user, thumb, 100);
    }
    return asUser(user, (db) =>
      db.query(
        `insert into public.card_attachments (card_id, path, thumb_path, width, height, size_bytes)
         values ($1, $2, $3, 800, 600, 1) returning size_bytes`,
        [cardId, path, thumb],
      ),
    );
  }

  it("allows 5 attachments per card and refuses the 6th", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    for (const n of [1, 2, 3, 4, 5]) await addPhoto(user, card.id, n);
    await expect(addPhoto(user, card.id, 6)).rejects.toThrow(/CB_LIMIT_ATTACHMENTS/);
  });

  it("records the real stored size, not the one sent", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    const result = await addPhoto(user, card.id, 1);
    expect(result.rows[0].size_bytes).toBe(1100);
  });

  it("refuses a row whose file was never uploaded", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    await expect(addPhoto(user, card.id, 1, false)).rejects.toThrow(/CB_UPLOAD_MISSING/);
  });

  it("refuses file paths outside the owner's own card folder", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    await expect(
      asUser(user, (db) =>
        db.query(
          `insert into public.card_attachments (card_id, path, thumb_path, width, height, size_bytes)
           values ($1, 'someone-else/x.webp', 'someone-else/x_thumb.webp', 10, 10, 10)`,
          [card.id],
        ),
      ),
    ).rejects.toThrow(/CB_UPLOAD_MISSING|card_attachments_path_owner/);
  });

  it("accepts a PDF and refuses going over 500 MB", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    const small = `${user}/${card.id}/a.pdf`;
    const huge = `${user}/${card.id}/b.pdf`;
    await fakeUpload(user, small, 2000);
    await fakeUpload(user, huge, 600 * 1024 * 1024);
    const insertPdf = (path: string) =>
      asUser(user, (db) =>
        db.query(
          "insert into public.card_attachments (card_id, kind, path, file_name, size_bytes) values ($1, 'pdf', $2, 'notes.pdf', 1)",
          [card.id, path],
        ),
      );
    await insertPdf(small);
    await expect(insertPdf(huge)).rejects.toThrow(/CB_LIMIT_STORAGE/);
  });

  it("hides attachments from other users and removes them with the card", async () => {
    const owner = await newUser();
    const other = await newUser();
    const card = await addCard(owner, null, null);
    await addPhoto(owner, card.id, 1);

    const seen = await asUser(other, (db) =>
      db.query("select 1 from public.card_attachments where card_id = $1", [card.id]),
    );
    expect(seen.rowCount).toBe(0);

    await asUser(owner, (db) => db.query("select public.delete_permanently('card', $1)", [card.id]));
    const left = await asAdmin((db) => db.query("select 1 from public.card_attachments where card_id = $1", [card.id]));
    expect(left.rowCount).toBe(0);
  });
});

describe("card comments", () => {
  const addComment = (user: string, cardId: string, body: string, actor: "user" | "claude" = "user") =>
    asUser(
      user,
      (db) =>
        one<{ id: string; author_id: string; actor: string }>(
          db,
          "insert into public.card_comments (card_id, body, actor, author_id) values ($1, $2, 'user', null) returning id, author_id, actor",
          [cardId, body],
        ),
      actor,
    );

  it("sets the author and actor itself, whatever the request says", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    const mine = await addComment(user, card.id, "By hand");
    expect(mine).toMatchObject({ author_id: user, actor: "user" });
    const claude = await addComment(user, card.id, "From Claude", "claude");
    expect(claude).toMatchObject({ author_id: user, actor: "claude" });
  });

  it("lets the author edit (marked edited) and delete, but not Claude, and never another user", async () => {
    const owner = await newUser();
    const other = await newUser();
    const card = await addCard(owner, null, null);
    const comment = await addComment(owner, card.id, "First");

    const edited = await asUser(owner, (db) =>
      db.query("update public.card_comments set body = 'Second' where id = $1 returning edited_at", [comment.id]),
    );
    expect(edited.rows[0].edited_at).not.toBeNull();

    const byClaude = await asUser(
      owner,
      (db) => db.query("update public.card_comments set body = 'Claude edit' where id = $1", [comment.id]),
      "claude",
    );
    expect(byClaude.rowCount).toBe(0);
    const byOther = await asUser(other, (db) => db.query("delete from public.card_comments where id = $1", [comment.id]));
    expect(byOther.rowCount).toBe(0);
    const seen = await asUser(other, (db) => db.query("select 1 from public.card_comments where id = $1", [comment.id]));
    expect(seen.rowCount).toBe(0);

    const removed = await asUser(owner, (db) => db.query("delete from public.card_comments where id = $1", [comment.id]));
    expect(removed.rowCount).toBe(1);
  });

  it("refuses a comment on another user's card", async () => {
    const owner = await newUser();
    const other = await newUser();
    const card = await addCard(owner, null, null);
    await expect(addComment(other, card.id, "Hi")).rejects.toThrow();
  });

  it("logs comments, and Undo removes Claude's comment", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    const tx = await asUserTx(
      user,
      (db) => db.query("insert into public.card_comments (card_id, body) values ($1, 'Undo me')", [card.id]),
      "claude",
    );
    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));
    const left = await asAdmin((db) => db.query("select 1 from public.card_comments where card_id = $1", [card.id]));
    expect(left.rowCount).toBe(0);
  });

  it("keeps at most 200 comments per card", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    await asAdmin((db) =>
      db.query(
        "insert into public.card_comments (user_id, card_id, body) select $1, $2, 'Note' from generate_series(1, 200)",
        [user, card.id],
      ),
    );
    await expect(addComment(user, card.id, "One more")).rejects.toThrow(/CB_LIMIT_COMMENTS/);
  });
});

describe("profile name, photo and card numbers", () => {
  it("accepts a name up to 60 characters and a photo path only in the person's own folder", async () => {
    const user = await newUser();
    const other = await newUser();
    await asUser(user, (db) => db.query("update public.profiles set display_name = 'Test Person' where id = $1", [user]));
    await expect(
      asUser(user, (db) => db.query("update public.profiles set display_name = $2 where id = $1", [user, "x".repeat(61)])),
    ).rejects.toThrow();
    await expect(
      asUser(user, (db) =>
        db.query("update public.profiles set avatar_path = $2 where id = $1", [user, `${other}/avatar-${other}.webp`]),
      ),
    ).rejects.toThrow(/profiles_avatar_path_owner/);
    await asUser(user, (db) =>
      db.query("update public.profiles set avatar_path = $2 where id = $1", [user, `${user}/avatar-${user}.webp`]),
    );
  });

  it("numbers cards per board, never reuses a number, and renumbers a card that moves board", async () => {
    const user = await newUser();
    const game = await starterBoard(user, "Game");
    const music = await starterBoard(user, "Music");
    const first = await addCard(user, game.boardId, game.columns[0]!.id);
    const second = await addCard(user, game.boardId, game.columns[0]!.id);
    const numbers = await asAdmin((db) =>
      db.query("select id, number from public.cards where id = any($1)", [[first.id, second.id]]),
    );
    const byId = new Map(numbers.rows.map((row: { id: string; number: number }) => [row.id, row.number]));
    expect(byId.get(second.id)).toBe((byId.get(first.id) ?? 0) + 1);

    // A client cannot pick its own number.
    await asUser(user, (db) => db.query("update public.cards set number = 999 where id = $1", [first.id]));
    const kept = await asAdmin((db) => one<{ number: number }>(db, "select number from public.cards where id = $1", [first.id]));
    expect(kept.number).toBe(byId.get(first.id));

    await asUser(user, (db) => db.query("select public.move_card($1, $2, $3, 1000)", [second.id, music.boardId, music.columns[0]!.id]));
    const moved = await asAdmin((db) => one<{ number: number }>(db, "select number from public.cards where id = $1", [second.id]));
    expect(moved.number).toBe(1);

    const key = await asAdmin((db) => one<{ key: string }>(db, "select key from public.boards where id = $1", [game.boardId]));
    expect(key.key).toBe("GAM");
  });
});

describe("create_board", () => {
  it("creates a board with 5 default columns as one undoable step", async () => {
    const user = await newUser();
    const tx = await asUserTx(user, (db) => db.query("select public.create_board('Podcast', 'pink', 'mic')"));

    const created = await asUser(user, async (db) => {
      const board = await one<{ id: string; position: number }>(
        db,
        "select id, position from public.boards where name = 'Podcast'",
      );
      const columns = (
        await db.query("select name from public.board_columns where board_id = $1 order by position", [board.id])
      ).rows.map((r) => r.name);
      return { board, columns };
    });
    expect(created.columns).toEqual(["Idea", "To do", "In progress", "Review", "Done"]);
    expect(created.board.position).toBe(4000); // after the 3 starter boards

    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));
    const left = await asAdmin((db) =>
      db.query(
        "select 1 from public.board_columns where board_id = $1 union all select 1 from public.boards where id = $1",
        [created.board.id],
      ),
    );
    expect(left.rowCount).toBe(0);
  });
});

describe("archive and permanent delete", () => {
  it("works without archiving first, removes the history, keeps a content-free entry, and cannot be undone", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null, "Private idea");
    await asUser(user, (db) => db.query("update public.cards set title = 'Edited idea' where id = $1", [card.id]));

    const tx = await asUserTx(user, (db) => db.query("select public.delete_permanently('card', $1)", [card.id]));

    const state = await asAdmin(async (db) => ({
      card: (await db.query("select 1 from public.cards where id = $1", [card.id])).rowCount,
      log: (
        await db.query("select action, before, after from public.activity_log where entity_id = $1 or card_id = $1", [
          card.id,
        ])
      ).rows,
    }));
    expect(state.card).toBe(0);
    expect(state.log).toEqual([{ action: "delete", before: null, after: null }]);

    await expect(asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]))).rejects.toThrow(
      /CB_UNDO_NOT_ALLOWED/,
    );
  });

  it("permanently deletes a board (not archived) with its columns, tags and cards", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user, "Music");
    await addCard(user, boardId, columns[0]!.id);
    await asUser(user, (db) => db.query("select public.delete_permanently('board', $1)", [boardId]));

    const left = await asAdmin((db) =>
      one<{ n: number }>(
        db,
        `select (select count(*) from public.board_columns where board_id = $1)
              + (select count(*) from public.cards where board_id = $1)
              + (select count(*) from public.boards where id = $1) as n`,
        [boardId],
      ),
    );
    expect(Number(left.n)).toBe(0);
  });

  it("restores an archived card for its owner only, and the restore can be undone", async () => {
    const owner = await newUser();
    const other = await newUser();
    const card = await addCard(owner, null, null, "Shelved idea");
    await asUser(owner, (db) => db.query("update public.cards set archived_at = now() where id = $1", [card.id]));
    // The same update restoreCard makes.
    const restore = "update public.cards set archived_at = null where id = $1 and archived_at is not null";
    const archivedAt = () =>
      asAdmin((db) =>
        one<{ archived_at: Date | null }>(db, "select archived_at from public.cards where id = $1", [card.id]),
      );

    const byOther = await asUser(other, (db) => db.query(restore, [card.id]));
    expect(byOther.rowCount).toBe(0); // another user cannot even see it
    expect((await archivedAt()).archived_at).not.toBeNull();

    const tx = await asUserTx(owner, (db) => db.query(restore, [card.id]));
    expect((await archivedAt()).archived_at).toBeNull();

    await asUser(owner, (db) => db.query("select public.undo_operation($1)", [tx]));
    expect((await archivedAt()).archived_at).not.toBeNull(); // undo puts it back in the archive
  });
});

describe("several rows in one insert (Claude's batch tools)", () => {
  /** A multi-row insert, as addChecklistItems sends it (one statement). */
  const insertItems = (userId: string, cardId: string, count: number, from = 0) =>
    asUserTx(userId, (db) =>
      db.query(
        `insert into public.checklist_items (card_id, text, position)
         select $1, 'step ' || n, n from generate_series($2::int, $3::int) as n`,
        [cardId, from + 1, from + count],
      ),
    );
  const countItems = (cardId: string) =>
    asAdmin((db) =>
      one<{ n: string }>(db, "select count(*) as n from public.checklist_items where card_id = $1", [cardId]),
    );

  it("adds many items as ONE logged change (one Undo removes them all)", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null, "Batch");
    const tx = await insertItems(user, card.id, 5);
    expect(Number((await countItems(card.id)).n)).toBe(5);
    const entries = await asAdmin((db) =>
      one<{ n: string }>(
        db,
        "select count(distinct tx_id) as n from public.activity_log where card_id = $1 and entity_type = 'checklist_item'",
        [card.id],
      ),
    );
    expect(Number(entries.n)).toBe(1);

    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));
    expect(Number((await countItems(card.id)).n)).toBe(0);
  });

  it("still enforces the 20-item limit inside one insert, all or nothing", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null, "Limit");
    await expect(insertItems(user, card.id, 21)).rejects.toThrow(/CB_LIMIT_CHECKLIST/);
    expect(Number((await countItems(card.id)).n)).toBe(0);

    await insertItems(user, card.id, 18);
    await expect(insertItems(user, card.id, 3, 18)).rejects.toThrow(/CB_LIMIT_CHECKLIST/);
    expect(Number((await countItems(card.id)).n)).toBe(18);
  });
});

describe("card time estimate", () => {
  it("allows 1 minute to 999 hours, or none", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null, "Estimate me");
    const setEstimate = (minutes: number | null) =>
      asUser(user, (db) => db.query("update public.cards set estimate_minutes = $1 where id = $2", [minutes, card.id]));

    await setEstimate(1);
    await setEstimate(59940);
    await setEstimate(null);
    await expect(setEstimate(0)).rejects.toThrow(/check/);
    await expect(setEstimate(59941)).rejects.toThrow(/check/);
  });

  it("still undoes a change logged before the estimate column existed", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null, "Before");
    const tx = await asUserTx(user, (db) =>
      db.query("update public.cards set title = 'After' where id = $1", [card.id]),
    );
    // Make the log look like it did before migration 14: no estimate_minutes key at all.
    await asAdmin((db) =>
      db.query(
        "update public.activity_log set before = before - 'estimate_minutes', after = after - 'estimate_minutes' where tx_id = $1",
        [tx],
      ),
    );

    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));
    const { title } = await asAdmin((db) =>
      one<{ title: string }>(db, "select title from public.cards where id = $1", [card.id]),
    );
    expect(title).toBe("Before");
  });
});

describe("activity_feed", () => {
  type FeedRow = {
    tx_id: string;
    last_id: string;
    actor: string;
    row_count: number;
    is_undo: boolean;
    undone: boolean;
    can_undo: boolean;
    entity_type: string;
    action: string;
    changed_fields: string[];
    after: Record<string, unknown> | null;
    from_column: string | null;
    to_column: string | null;
  };
  const feed = (userId: string, args = "") =>
    asUser(userId, async (db) => (await db.query<FeedRow>(`select * from public.activity_feed(${args})`)).rows);

  let user: string;
  let moveTx: string;

  beforeAll(async () => {
    user = await newUser();
    // 1. A new board: 1 board row + 5 column rows in one change.
    await asUser(user, (db) => db.query("select public.create_board('Podcast', 'pink', 'mic')"));
    // 2. A card, then 3. a move to another column (by Claude).
    const { boardId, columns } = await starterBoard(user);
    const card = await addCard(user, boardId, columns[0]!.id, "Boss fight");
    moveTx = await asUserTx(
      user,
      (db) => db.query("update public.cards set column_id = $1 where id = $2", [columns[1]!.id, card.id]),
      "claude",
    );
  });

  it("returns one entry per change, newest first, described by its biggest item", async () => {
    const rows = await feed(user);
    expect(rows.map((row) => [row.entity_type, row.action, row.row_count])).toEqual([
      ["card", "update", 1],
      ["card", "insert", 1],
      ["board", "insert", 6], // the board, not one of its 5 new columns
    ]);
    const move = rows[0]!;
    expect(move.actor).toBe("claude");
    expect(move.changed_fields).toEqual(["column_id"]);
    expect([move.from_column, move.to_column]).toEqual(["Idea", "To do"]);
    expect(move.after).not.toHaveProperty("description"); // long text is left out
  });

  it("filters by who made the change and pages without repeating entries", async () => {
    expect((await feed(user, "p_actor => 'claude'")).map((row) => row.tx_id)).toEqual([moveTx]);
    expect(await feed(user, "p_actor => 'user'")).toHaveLength(2);

    const first = await feed(user, "p_limit => 2");
    const older = await feed(user, `p_before_id => ${first.at(-1)!.last_id}`);
    expect(first).toHaveLength(2);
    expect(older.map((row) => row.entity_type)).toEqual(["board"]);
  });

  it("marks undone changes and undo entries, which cannot be undone again", async () => {
    await asUser(user, (db) => db.query("select public.undo_operation($1)", [moveTx]));
    const [undo, move] = await feed(user, "p_limit => 2");
    expect([undo!.is_undo, undo!.can_undo]).toEqual([true, false]);
    expect([move!.tx_id, move!.undone, move!.can_undo]).toEqual([moveTx, true, false]);
  });

  it("shows only the last 30 days", async () => {
    const before = (await feed(user)).length;
    // A change from 31 days ago (written directly, as the nightly job may not have run yet).
    await asAdmin((db) =>
      db.query(
        `insert into public.activity_log (user_id, tx_id, entity_type, entity_id, actor, action, after, created_at)
         values ($1, 1, 'card', gen_random_uuid(), 'user', 'insert', '{"title": "Old"}', now() - interval '31 days')`,
        [user],
      ),
    );
    expect(await feed(user)).toHaveLength(before);
  });

  it("never shows another user's history", async () => {
    const other = await newUser(); // has 3 starter boards, created without activity
    expect(await feed(other)).toEqual([]);
    expect(await feed(other, `p_before_id => 9223372036854775807`)).toEqual([]);
  });
});

describe("activity_stats", () => {
  type StatsRow = {
    actor: string;
    changes: number;
    cards_created: number;
    cards_changed: number;
    cards_moved: number;
    checklist_items_added: number;
  };
  const stats = (userId: string, days = 7) =>
    asUser(userId, async (db) => (await db.query<StatsRow>("select * from public.activity_stats($1)", [days])).rows);

  it("counts each person's changes, leaves out undo entries, and never counts another user", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    await addCard(user, boardId, columns[0]!.id, "Mine"); // you: 1 card created

    // Claude: create a card, move it twice (one card moved), rename it, add 2 checklist items at once.
    const claudeCard = await asUser(
      user,
      (db) =>
        one<{ id: string }>(
          db,
          "insert into public.cards (board_id, column_id, title) values ($1, $2, 'From Claude') returning id",
          [boardId, columns[0]!.id],
        ),
      "claude",
    );
    for (const column of [columns[1]!, columns[2]!]) {
      await asUser(
        user,
        (db) => db.query("update public.cards set column_id = $1 where id = $2", [column.id, claudeCard.id]),
        "claude",
      );
    }
    const renameTx = await asUserTx(
      user,
      (db) => db.query("update public.cards set title = 'Renamed' where id = $1", [claudeCard.id]),
      "claude",
    );
    await asUser(
      user,
      (db) =>
        db.query("insert into public.checklist_items (card_id, text) values ($1, 'a'), ($1, 'b')", [claudeCard.id]),
      "claude",
    );
    // You undo Claude's rename: the undo itself is not new work.
    await asUser(user, (db) => db.query("select public.undo_operation($1)", [renameTx]));
    // A Claude change from 8 days ago: outside this week.
    await asAdmin((db) =>
      db.query(
        `insert into public.activity_log (user_id, actor_id, tx_id, entity_type, entity_id, actor, action, after, created_at)
         values ($1, $1, 1, 'card', gen_random_uuid(), 'claude', 'insert', '{"title": "Old"}', now() - interval '8 days')`,
        [user],
      ),
    );

    expect(await stats(user)).toEqual([
      { actor: "user", changes: 1, cards_created: 1, cards_changed: 0, cards_moved: 0, checklist_items_added: 0 },
      { actor: "claude", changes: 5, cards_created: 1, cards_changed: 1, cards_moved: 1, checklist_items_added: 2 },
    ]);
    expect((await stats(user, 30)).find((row) => row.actor === "claude")?.cards_created).toBe(2);

    const other = await newUser();
    expect(await stats(other)).toEqual([]);
  });
});

describe("Claude (MCP) access", () => {
  it("records Claude as the actor and refuses deletion by Claude", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    const tx = await asUserTx(
      user,
      (db) => db.query("update public.cards set title = 'From Claude' where id = $1", [card.id]),
      "claude",
    );
    const entry = await asAdmin((db) =>
      one<{ actor: string }>(db, "select actor from public.activity_log where tx_id = $1", [tx]),
    );
    expect(entry.actor).toBe("claude");

    await asUser(user, (db) => db.query("update public.cards set archived_at = now() where id = $1", [card.id]));
    await expect(
      asUser(user, (db) => db.query("select public.delete_permanently('card', $1)", [card.id]), "claude"),
    ).rejects.toThrow(/CB_FORBIDDEN/);
  });

  it("allows 30 Claude changes per minute and refuses the 31st", async () => {
    const user = await newUser();
    const card = await addCard(user, null, null);
    for (let i = 1; i <= 30; i++) {
      await asUser(
        user,
        (db) => db.query("update public.cards set title = $2 where id = $1", [card.id, `t${i}`]),
        "claude",
      );
    }
    await expect(
      asUser(user, (db) => db.query("update public.cards set title = 'too many' where id = $1", [card.id]), "claude"),
    ).rejects.toThrow(/CB_RATE_LIMIT/);
    // The user themself is not limited.
    await asUser(user, (db) => db.query("update public.cards set title = 'mine' where id = $1", [card.id]));
  });
});

describe("account deletion", () => {
  it("removes every row the user owns", async () => {
    const user = await createUser(); // deleted here, not in afterAll
    const { boardId, columns } = await starterBoard(user);
    const card = await addCard(user, boardId, columns[0]!.id);
    await asUser(user, (db) =>
      db.query("insert into public.checklist_items (card_id, text) values ($1, 'x')", [card.id]),
    );
    await deleteUser(user);

    const left = await asAdmin((db) =>
      one<{ n: string }>(
        db,
        `select ((select count(*) from public.profiles where id = $1)
              + (select count(*) from public.boards where user_id = $1)
              + (select count(*) from public.board_columns where user_id = $1)
              + (select count(*) from public.cards where user_id = $1)
              + (select count(*) from public.checklist_items where user_id = $1)
              + (select count(*) from public.activity_log where user_id = $1))::text as n`,
        [user],
      ),
    );
    expect(left.n).toBe("0");
  });
});
