import { describe, expect, it } from "vitest";

import { buildExport, exportFileName, type CardRow, type ExportInput } from "@/lib/export-data";

/** Made-up data only. */
function card(overrides: Partial<CardRow>): CardRow {
  return {
    id: "c0",
    board_id: "b1",
    column_id: "col-idea",
    title: "Card",
    description: "",
    priority: "none",
    due_date: null,
    estimate_minutes: null,
    blocked_reason: null,
    position: 1,
    archived_at: null,
    created_at: "2026-11-30T10:00:00Z",
    updated_at: "2026-11-30T10:00:00Z",
    card_tags: [],
    checklist_items: [],
    card_links: [],
    card_attachments: [],
    ...overrides,
  };
}

const input: ExportInput = {
  email: "someone@example.com",
  profile: { theme_mode: "dark", accent_color: "violet" },
  exportedAt: "2026-12-01T12:00:00Z",
  boards: [
    {
      id: "b1",
      name: "Game",
      color: "violet",
      icon: "gamepad",
      position: 1,
      archived_at: null,
      created_at: "2026-11-01T00:00:00Z",
      board_columns: [
        { id: "col-done", name: "Done", color: null, position: 2 },
        { id: "col-idea", name: "Idea", color: "blue", position: 1 },
      ],
      tags: [{ id: "t1", name: "combat", color: "red" }],
    },
  ],
  cards: [
    card({ id: "c2", column_id: "col-done", title: "Ship it", position: 1 }),
    card({
      id: "c1",
      title: "Boss fight",
      position: 5,
      estimate_minutes: 90,
      card_tags: [{ tag_id: "t1" }, { tag_id: "gone" }],
      checklist_items: [
        { text: "second", done: false, position: 2 },
        { text: "first", done: true, position: 1 },
      ],
      card_attachments: [{ path: "user/c1/p1.webp", size_bytes: 1234, width: 800, height: 600, created_at: "2026-11-30T11:00:00Z", position: 1 }],
    }),
    card({ id: "c3", board_id: null, column_id: null, title: "Inbox idea" }),
  ],
  activity: [
    {
      tx_id: 7,
      created_at: "2026-11-30T10:00:00Z",
      actor: "user",
      action: "insert",
      entity_type: "card",
      entity_id: "c1",
      before: null,
      after: { title: "Boss fight", user_id: "u1" },
      undone_at: null,
    },
    {
      tx_id: 9,
      created_at: "2026-12-01T09:00:00Z",
      actor: "claude",
      action: "update",
      entity_type: "card",
      entity_id: "c1",
      before: { title: "Boss" },
      after: { title: "Boss fight" },
      undone_at: null,
    },
  ],
};

describe("buildExport", () => {
  const result = buildExport(input);

  it("says what it is and whose it is", () => {
    expect(result.format).toBe("creator-board-export");
    expect(result.version).toBe(1);
    expect(result.account).toEqual({ email: "someone@example.com" });
    expect(result.settings).toEqual({ theme: "dark", accent: "violet" });
  });

  it("orders columns and cards like the board, with names instead of ids", () => {
    const board = result.boards[0]!;
    expect(board.columns.map((column) => column.name)).toEqual(["Idea", "Done"]);
    expect(board.cards.map((c) => [c.title, c.column])).toEqual([
      ["Boss fight", "Idea"],
      ["Ship it", "Done"],
    ]);
  });

  it("includes card details: tags by name, checklist in order, estimate", () => {
    const boss = result.boards[0]!.cards[0]!;
    expect(boss.tags).toEqual(["combat"]); // a tag id that no longer exists is skipped
    expect(boss.checklist).toEqual([
      { text: "first", done: true },
      { text: "second", done: false },
    ]);
    expect(boss.estimateMinutes).toBe(90);
  });

  it("lists photos by file name and size, without the storage path", () => {
    expect(result.boards[0]!.cards[0]!.photos).toEqual([
      { fileName: "p1.webp", sizeBytes: 1234, width: 800, height: 600, addedAt: "2026-11-30T11:00:00Z" },
    ]);
    expect(JSON.stringify(result)).not.toContain("user/c1/p1.webp");
  });

  it("puts inbox cards in their own list", () => {
    expect(result.inbox.map((c) => c.title)).toEqual(["Inbox idea"]);
  });

  it("includes history newest first, says who did it, and drops user ids", () => {
    expect(result.history.map((entry) => [entry.changeId, entry.by])).toEqual([
      ["9", "claude"],
      ["7", "you"],
    ]);
    expect(result.history[1]!.after).toEqual({ title: "Boss fight" });
    expect(JSON.stringify(result)).not.toContain("user_id");
  });
});

describe("exportFileName", () => {
  it("names the file after the export date", () => {
    expect(exportFileName("2026-12-01T12:00:00Z")).toBe("creator-board-export-2026-12-01.json");
  });
});
