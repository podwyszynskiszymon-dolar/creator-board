import { asUser } from "../db/helpers";

/**
 * Made-up content for the demo video (TEST project only): an "Indie Game" board
 * that looks lived-in, then a few changes made AS CLAUDE (a token with a
 * client_id, exactly like Claude's), so Activity shows real "Claude" entries.
 * Nothing here is real data.
 */

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

type NewCard = {
  column: string;
  title: string;
  description?: string;
  priority?: "none" | "low" | "medium" | "high";
  due?: number; // days from today
  estimate?: number; // minutes
  blocked?: string;
  tags?: string[];
  checklist?: [string, boolean][];
};

const CARDS: NewCard[] = [
  { column: "Idea", title: "Weather system", tags: ["level design"], estimate: 240 },
  { column: "Idea", title: "Photo mode", priority: "low", tags: ["art"] },
  {
    column: "To do",
    title: "Boss fight: phase 2",
    description: "The boss summons minions at half health. Needs the final sprite sheet.",
    priority: "high",
    due: 3,
    estimate: 120,
    blocked: "Waiting for the boss sprite sheet",
    tags: ["combat"],
    checklist: [
      ["Attack patterns", true],
      ["Minion spawns", false],
      ["Arena hazards", false],
    ],
  },
  { column: "To do", title: "Main menu music", priority: "medium", due: 6, estimate: 180, tags: ["audio"] },
  {
    column: "In progress",
    title: "Parry mechanic",
    priority: "high",
    due: -1,
    estimate: 90,
    tags: ["combat"],
    checklist: [
      ["Timing window", true],
      ["Stagger animation", true],
      ["Sound effect", false],
      ["Tutorial prompt", false],
    ],
  },
  {
    column: "In progress",
    title: "Forest tileset",
    priority: "medium",
    due: 1,
    estimate: 300,
    tags: ["art", "level design"],
  },
  { column: "Review", title: "Save system", priority: "medium", estimate: 150 },
  { column: "Done", title: "Player movement", priority: "high", tags: ["combat"] },
  { column: "Done", title: "Footstep sounds", tags: ["audio"] },
];

const TAGS: [string, string][] = [
  ["combat", "red"],
  ["art", "violet"],
  ["audio", "teal"],
  ["level design", "amber"],
];

export async function seedDemo(userId: string): Promise<{ boardId: string }> {
  const boardId = await asUser(userId, async (db) => {
    // Only the demo board is shown: the starter boards go to the archive.
    await db.query("update public.boards set archived_at = now()");
    const board = await db.query<{ id: string }>(
      "select id from public.create_board('Indie Game', 'violet', 'gamepad-2')",
    );
    const id = board.rows[0]?.id;
    if (!id) throw new Error("demo board not created");

    const columns = await db.query<{ id: string; name: string }>(
      "select id, name from public.board_columns where board_id = $1",
      [id],
    );
    const columnId = new Map(columns.rows.map((c) => [c.name, c.id]));
    const tagId = new Map<string, string>();
    for (const [name, color] of TAGS) {
      const tag = await db.query<{ id: string }>(
        "insert into public.tags (board_id, name, color) values ($1, $2, $3) returning id",
        [id, name, color],
      );
      tagId.set(name, tag.rows[0]?.id ?? "");
    }

    let position = 1000;
    for (const card of CARDS) {
      const inserted = await db.query<{ id: string }>(
        `insert into public.cards (board_id, column_id, title, description, priority, due_date, estimate_minutes, blocked_reason, position)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
        [
          id,
          columnId.get(card.column),
          card.title,
          card.description ?? "",
          card.priority ?? "none",
          card.due === undefined ? null : day(card.due),
          card.estimate ?? null,
          card.blocked ?? null,
          (position += 1000),
        ],
      );
      const cardId = inserted.rows[0]?.id;
      for (const tag of card.tags ?? []) {
        await db.query("insert into public.card_tags (card_id, tag_id, board_id) values ($1, $2, $3)", [
          cardId,
          tagId.get(tag),
          id,
        ]);
      }
      let itemPosition = 0;
      for (const [text, done] of card.checklist ?? []) {
        await db.query("insert into public.checklist_items (card_id, text, done, position) values ($1, $2, $3, $4)", [
          cardId,
          text,
          done,
          (itemPosition += 1000),
        ]);
      }
    }
    return id;
  });

  // Three changes made by "Claude", each its own undoable step (newest on top in Activity).
  await asUser(
    userId,
    async (db) => {
      const todo = await db.query<{ id: string }>(
        "select id from public.board_columns where board_id = $1 and name = 'To do'",
        [boardId],
      );
      await db.query(
        `insert into public.cards (board_id, column_id, title, priority, estimate_minutes, position)
         values ($1, $2, 'Combo system: light attack chain', 'medium', 60, 500)`,
        [boardId, todo.rows[0]?.id],
      );
    },
    "claude",
  );
  await asUser(
    userId,
    (db) =>
      db.query(
        `update public.cards set priority = 'high', due_date = $1 where board_id = $2 and title = 'Main menu music'`,
        [day(2), boardId],
      ),
    "claude",
  );
  await asUser(
    userId,
    (db) =>
      db.query(
        `insert into public.checklist_items (card_id, text, position)
         select id, item, n * 1000 from public.cards,
           unnest(array['Compose loop', 'Mix and master', 'Hook up in menu']) with ordinality as t(item, n)
         where board_id = $1 and title = 'Main menu music'`,
        [boardId],
      ),
    "claude",
  );
  return { boardId };
}
