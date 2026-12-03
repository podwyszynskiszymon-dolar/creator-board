import { afterAll, describe, expect, it } from "vitest";

import { asAdmin, asUser, asUserTx, createUser, deleteUser, one, pool, starterBoard, testEmail } from "./helpers";

/**
 * Duplicate card (migration 24), moving between owners, and time tracking
 * (migration 25) against the TEST project. Made-up users and data only.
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

async function share(owner: string, boardId: string, member: string, role: "editor" | "viewer") {
  await asUser(owner, (db) =>
    db.query("insert into public.board_invites (board_id, email, role) values ($1, $2, $3)", [boardId, testEmail(member), role]),
  );
  const invite = await asUser(member, (db) => one<{ id: string }>(db, "select id from public.my_invitations()"));
  await asUser(member, (db) => db.query("select public.accept_invitation($1)", [invite.id]));
}

async function addCard(user: string, boardId: string, columnId: string, title = "Boss fight") {
  return asUser(user, (db) =>
    one<{ id: string }>(db, "insert into public.cards (board_id, column_id, title) values ($1, $2, $3) returning id", [
      boardId,
      columnId,
      title,
    ]),
  );
}

/** A board with one card, shared with an editor and a viewer; plus an outsider. */
async function sharedCard() {
  const owner = await newUser();
  const editor = await newUser();
  const viewer = await newUser();
  const outsider = await newUser();
  const board = await starterBoard(owner, "Game");
  const card = await addCard(owner, board.boardId, board.columns[0]!.id);
  await share(owner, board.boardId, editor, "editor");
  await share(owner, board.boardId, viewer, "viewer");
  return { owner, editor, viewer, outsider, board, card };
}

const rows = (user: string, sql: string, params: unknown[] = []) =>
  asUser(user, async (db) => (await db.query(sql, params)).rowCount ?? 0);

describe("duplicate_card", () => {
  it("copies the content only, unticks the checklist and puts the copy right under the original", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const column = columns[0]!.id;
    const original = await addCard(user, boardId, column);
    const below = await addCard(user, boardId, column, "Next card");
    await asUser(user, async (db) => {
      await db.query(
        "update public.cards set description = 'Phase one', priority = 'high', due_date = '2026-12-24', estimate_minutes = 90, blocked_reason = 'Waiting', position = 1000 where id = $1",
        [original.id],
      );
      const tag = await one<{ id: string }>(db, "insert into public.tags (board_id, name) values ($1, 'fight') returning id", [boardId]);
      await db.query("insert into public.card_tags (card_id, tag_id, board_id) values ($1, $2, $3)", [original.id, tag.id, boardId]);
      await db.query("insert into public.checklist_items (card_id, text, done, position) values ($1, 'Stats', true, 1000), ($1, 'Attacks', false, 2000)", [original.id]);
      await db.query("insert into public.card_links (card_id, url) values ($1, 'https://example.com/doc')", [original.id]);
      await db.query("insert into public.card_comments (card_id, body) values ($1, 'Not copied')", [original.id]);
      await db.query("update public.cards set position = 2000 where id = $1", [below.id]);
    });

    const copy = await asUser(user, (db) =>
      one<{ id: string }>(db, "select public.duplicate_card($1, 'Boss fight (copy)') as id", [original.id]),
    );

    const result = await asUser(user, async (db) => ({
      card: await one<Record<string, unknown>>(
        db,
        "select title, description, priority, due_date::text, estimate_minutes, blocked_reason, column_id, number from public.cards where id = $1",
        [copy.id],
      ),
      positions: (
        await db.query<{ id: string }>("select id from public.cards where column_id = $1 order by position", [column])
      ).rows.map((r) => r.id),
      tags: (await db.query("select 1 from public.card_tags where card_id = $1", [copy.id])).rowCount,
      checklist: (
        await db.query<{ text: string; done: boolean }>(
          "select text, done from public.checklist_items where card_id = $1 order by position",
          [copy.id],
        )
      ).rows,
      links: (await db.query("select 1 from public.card_links where card_id = $1", [copy.id])).rowCount,
      comments: (await db.query("select 1 from public.card_comments where card_id = $1", [copy.id])).rowCount,
    }));

    expect(result.card).toMatchObject({
      title: "Boss fight (copy)",
      description: "Phase one",
      priority: "high",
      due_date: "2026-12-24",
      estimate_minutes: 90,
      blocked_reason: null,
      column_id: column,
    });
    expect(result.card.number).not.toBeNull();
    expect(result.positions.indexOf(copy.id)).toBe(result.positions.indexOf(original.id) + 1);
    expect(result.positions.indexOf(below.id)).toBe(result.positions.indexOf(copy.id) + 1);
    expect(result.tags).toBe(1);
    expect(result.checklist).toEqual([
      { text: "Stats", done: false },
      { text: "Attacks", done: false },
    ]);
    expect(result.links).toBe(1);
    expect(result.comments).toBe(0);
  });

  it("is one change: a single Undo removes the copy with its checklist", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const original = await addCard(user, boardId, columns[0]!.id);
    await asUser(user, (db) => db.query("insert into public.checklist_items (card_id, text) values ($1, 'Stats')", [original.id]));

    const tx = await asUserTx(user, (db) => db.query("select public.duplicate_card($1, 'Copy')", [original.id]));
    expect(await rows(user, "select 1 from public.cards where title = 'Copy'")).toBe(1);
    await asUser(user, (db) => db.query("select public.undo_operation($1)", [tx]));
    expect(await rows(user, "select 1 from public.cards where title = 'Copy'")).toBe(0);
    expect(await rows(user, "select 1 from public.checklist_items where text = 'Stats'")).toBe(1);
  });

  it("refuses viewers, outsiders and archived cards; an editor may duplicate", async () => {
    const { owner, editor, viewer, outsider, card } = await sharedCard();
    await expect(asUser(viewer, (db) => db.query("select public.duplicate_card($1, 'X')", [card.id]))).rejects.toThrow(/CB_FORBIDDEN/);
    await expect(asUser(outsider, (db) => db.query("select public.duplicate_card($1, 'X')", [card.id]))).rejects.toThrow(/CB_NOT_FOUND/);
    await asUser(editor, (db) => db.query("select public.duplicate_card($1, 'By editor')", [card.id]));
    expect(await rows(owner, "select 1 from public.cards where title = 'By editor' and user_id = $1", [owner])).toBe(1);

    await asUser(owner, (db) => db.query("update public.cards set archived_at = now() where id = $1", [card.id]));
    await expect(asUser(owner, (db) => db.query("select public.duplicate_card($1, 'X')", [card.id]))).rejects.toThrow(
      /CB_CARD_ARCHIVED/,
    );
  });

  it("respects the 500 cards per board limit", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    await asUser(user, (db) =>
      db.query(
        "insert into public.cards (board_id, column_id, title) select $1, $2, 'C' || g from generate_series(1, 500) g",
        [boardId, columns[0]!.id],
      ),
    );
    const card = await asUser(user, (db) => one<{ id: string }>(db, "select id from public.cards where title = 'C1'"));
    await expect(asUser(user, (db) => db.query("select public.duplicate_card($1, 'X')", [card.id]))).rejects.toThrow(
      /CB_LIMIT_CARDS/,
    );
  });
});

describe("moving a card to another board", () => {
  it("only works between boards of the same owner", async () => {
    const { editor, board, card } = await sharedCard();
    const own = await starterBoard(editor, "Video");
    // The editor's own board belongs to someone else than the card's board.
    await expect(
      asUser(editor, (db) => db.query("select public.move_card($1, $2, $3, 500)", [card.id, own.boardId, own.columns[0]!.id])),
    ).rejects.toThrow();
    expect(await rows(editor, "select 1 from public.cards where id = $1 and board_id = $2", [card.id, board.boardId])).toBe(1);
  });
});

describe("time entries", () => {
  /** Moves an entry's start back in time (as admin), to simulate a timer that ran a while. */
  const backdate = (entryId: string, minutes: number) =>
    asAdmin((db) =>
      db.query("update public.time_entries set started_at = now() - make_interval(mins => $2) where id = $1", [entryId, minutes]),
    );

  it("an editor tracks time; members see it, an outsider sees nothing", async () => {
    const { owner, editor, viewer, outsider, card } = await sharedCard();
    const entry = await asUser(editor, (db) => one<{ id: string }>(db, "select public.start_timer($1) as id", [card.id]));
    const stored = await asAdmin((db) =>
      one<{ created_by: string; user_id: string; ended_at: string | null }>(
        db,
        "select created_by, user_id, ended_at from public.time_entries where id = $1",
        [entry.id],
      ),
    );
    expect(stored).toEqual({ created_by: editor, user_id: owner, ended_at: null });

    for (const user of [owner, editor, viewer]) {
      expect(await rows(user, "select 1 from public.time_entries where card_id = $1", [card.id])).toBe(1);
    }
    expect(await rows(outsider, "select 1 from public.time_entries where card_id = $1", [card.id])).toBe(0);
  });

  it("a viewer and Claude can read but not track", async () => {
    const { owner, viewer, card } = await sharedCard();
    await expect(asUser(viewer, (db) => db.query("select public.start_timer($1)", [card.id]))).rejects.toThrow(/CB_FORBIDDEN/);
    const manual =
      "insert into public.time_entries (card_id, source, started_at, ended_at) values ($1, 'manual', now() - interval '2 hours', now() - interval '1 hour')";
    await expect(asUser(viewer, (db) => db.query(manual, [card.id]))).rejects.toThrow();
    await expect(asUser(owner, (db) => db.query(manual, [card.id]), "claude")).rejects.toThrow();
    await asUser(owner, (db) => db.query(manual, [card.id]));
    expect(await rows(owner, "select 1 from public.time_entries where card_id = $1", [card.id])).toBe(1);
  });

  it("people change and delete only their own entries", async () => {
    const { owner, editor, card } = await sharedCard();
    const entry = await asUser(owner, (db) =>
      one<{ id: string }>(
        db,
        "insert into public.time_entries (card_id, source, started_at, ended_at) values ($1, 'manual', now() - interval '2 hours', now() - interval '1 hour') returning id",
        [card.id],
      ),
    );
    expect(await rows(editor, "update public.time_entries set note = 'mine now' where id = $1", [entry.id])).toBe(0);
    expect(await rows(editor, "delete from public.time_entries where id = $1", [entry.id])).toBe(0);
    expect(await rows(owner, "update public.time_entries set note = 'Level design' where id = $1", [entry.id])).toBe(1);
    // Who tracked it cannot be changed.
    await asUser(owner, (db) => db.query("update public.time_entries set created_by = $2 where id = $1", [entry.id, editor]));
    const after = await asAdmin((db) => one<{ created_by: string }>(db, "select created_by from public.time_entries where id = $1", [entry.id]));
    expect(after.created_by).toBe(owner);
    expect(await rows(owner, "delete from public.time_entries where id = $1", [entry.id])).toBe(1);
  });

  it("keeps one running timer per person: starting on another card stops the first", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const a = await addCard(user, boardId, columns[0]!.id, "A");
    const b = await addCard(user, boardId, columns[0]!.id, "B");

    const first = await asUser(user, (db) => one<{ id: string }>(db, "select public.start_timer($1) as id", [a.id]));
    await backdate(first.id, 10);
    await asUser(user, (db) => db.query("select public.start_timer($1)", [b.id]));

    const entries = await asUser(user, (db) =>
      db.query<{ card_id: string; running: boolean }>(
        "select card_id, ended_at is null as running from public.time_entries order by started_at",
      ),
    );
    expect(entries.rows).toEqual([
      { card_id: a.id, running: false },
      { card_id: b.id, running: true },
    ]);
    // The database itself refuses a second running timer.
    await expect(
      asUser(user, (db) => db.query("insert into public.time_entries (card_id, source) values ($1, 'timer')", [a.id])),
    ).rejects.toThrow();
  });

  it("drops a timer stopped within a minute, and caps a forgotten one at 24 hours", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const card = await addCard(user, boardId, columns[0]!.id);

    await asUser(user, (db) => db.query("select public.start_timer($1)", [card.id]));
    const quick = await asUser(user, (db) => one<{ seconds: number }>(db, "select public.stop_timer() as seconds"));
    expect(quick.seconds).toBe(0);
    expect(await rows(user, "select 1 from public.time_entries")).toBe(0);

    const none = await asUser(user, (db) => one<{ seconds: number | null }>(db, "select public.stop_timer() as seconds"));
    expect(none.seconds).toBeNull();

    const long = await asUser(user, (db) => one<{ id: string }>(db, "select public.start_timer($1) as id", [card.id]));
    await backdate(long.id, 30 * 60);
    const capped = await asUser(user, (db) => one<{ seconds: number }>(db, "select public.stop_timer() as seconds"));
    expect(capped.seconds).toBe(24 * 3600);
  });

  it("refuses time in the future and entries longer than 24 hours", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const card = await addCard(user, boardId, columns[0]!.id);
    const insert = (start: string, end: string) =>
      asUser(user, (db) =>
        db.query(
          `insert into public.time_entries (card_id, source, started_at, ended_at) values ($1, 'manual', now() + interval '${start}', now() + interval '${end}')`,
          [card.id],
        ),
      );
    await expect(insert("1 hour", "2 hours")).rejects.toThrow(/CB_TIME_IN_FUTURE/);
    await expect(insert("-30 hours", "-5 hours")).rejects.toThrow(/time_entries_max_24h/);
    await expect(insert("-2 hours", "-3 hours")).rejects.toThrow(/time_entries_ends_after_start/);
    await insert("-3 hours", "-2 hours");
  });

  it("allows at most 1,000 entries per card", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const card = await addCard(user, boardId, columns[0]!.id);
    // Seeded as admin: 1,000 inserts as the user would each count the card's entries through
    // row-level security (slow in a test; a person adds one entry at a time).
    await asAdmin((db) =>
      db.query(
        "insert into public.time_entries (user_id, card_id, created_by, source, started_at, ended_at) select $2, $1, $2, 'manual', now() - interval '2 hours', now() - interval '1 hour' from generate_series(1, 1000)",
        [card.id, user],
      ),
    );
    await expect(
      asUser(user, (db) =>
        db.query(
          "insert into public.time_entries (card_id, source, started_at, ended_at) values ($1, 'manual', now() - interval '2 hours', now() - interval '1 hour')",
          [card.id],
        ),
      ),
    ).rejects.toThrow(/CB_LIMIT_TIME_ENTRIES/);
  });

  it("goes with the card when the card is deleted", async () => {
    const user = await newUser();
    const { boardId, columns } = await starterBoard(user);
    const card = await addCard(user, boardId, columns[0]!.id);
    await asUser(user, (db) =>
      db.query(
        "insert into public.time_entries (card_id, source, started_at, ended_at) values ($1, 'manual', now() - interval '2 hours', now() - interval '1 hour')",
        [card.id],
      ),
    );
    await asAdmin((db) => db.query("delete from public.cards where id = $1", [card.id]));
    expect(await asAdmin(async (db) => (await db.query("select 1 from public.time_entries where card_id = $1", [card.id])).rowCount)).toBe(0);
  });
});
