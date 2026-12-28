import { describe, expect, it } from "vitest";

import { changeKind, dayLabel, parseActorFilter, summarize, type SummaryInput } from "@/lib/activity";

/** A plain change; each test overrides only what matters. Made-up data only. */
function change(overrides: Partial<SummaryInput>): SummaryInput {
  return {
    entityType: "card",
    action: "update",
    changedFields: [],
    before: null,
    after: null,
    rowCount: 1,
    isUndo: false,
    cardTitle: null,
    tagName: null,
    fromColumn: null,
    toColumn: null,
    toBoard: null,
    ...overrides,
  };
}

describe("summarize", () => {
  it("describes creating cards on a board and in the inbox", () => {
    expect(summarize(change({ action: "insert", after: { title: "Boss fight", board_id: "b1" }, toColumn: "Idea" }))).toBe(
      'Added card "Boss fight" to Idea',
    );
    expect(summarize(change({ action: "insert", after: { title: "Quick idea", board_id: null } }))).toBe(
      'Added card "Quick idea" to the Inbox',
    );
  });

  it("describes moving a card between columns and boards", () => {
    const card = { title: "Boss fight", board_id: "b1" };
    expect(
      summarize(change({ changedFields: ["column_id", "position"], before: card, after: card, fromColumn: "To do", toColumn: "Done" })),
    ).toBe('Moved card "Boss fight" from To do to Done');
    expect(
      summarize(change({ changedFields: ["board_id", "column_id"], before: { ...card, board_id: null }, after: card, toBoard: "Game" })),
    ).toBe('Moved card "Boss fight" from the Inbox to Game');
    expect(summarize(change({ changedFields: ["board_id", "column_id"], before: card, after: { ...card, board_id: null } }))).toBe(
      'Moved card "Boss fight" to the Inbox',
    );
  });

  it("tells archiving from restoring", () => {
    const archived = { title: "Old idea", archived_at: "2026-11-30T10:00:00Z" };
    const active = { title: "Old idea", archived_at: null };
    expect(summarize(change({ changedFields: ["archived_at"], before: active, after: archived }))).toBe('Archived card "Old idea"');
    expect(summarize(change({ changedFields: ["archived_at"], before: archived, after: active }))).toBe('Restored card "Old idea"');
    expect(
      summarize(change({ entityType: "board", changedFields: ["archived_at"], before: { name: "Music" }, after: { name: "Music", archived_at: "x" } })),
    ).toBe('Archived board "Music"');
  });

  it("names the edited card fields, and renames", () => {
    expect(summarize(change({ changedFields: ["description", "due_date"], after: { title: "Trailer" } }))).toBe(
      'Edited the description, due date of card "Trailer"',
    );
    expect(summarize(change({ changedFields: ["title"], before: { title: "Old" }, after: { title: "New" } }))).toBe(
      'Renamed card "Old" to "New"',
    );
  });

  it("calls a big renumber a tidy-up, not one card", () => {
    expect(summarize(change({ changedFields: ["position"], after: { title: "A" }, rowCount: 40 }))).toBe(
      "Tidied the card order in a column",
    );
  });

  it("describes checklist, tags and links with the card title", () => {
    expect(
      summarize(change({ entityType: "checklist_item", changedFields: ["done"], after: { text: "Record intro", done: true }, cardTitle: "Video 1" })),
    ).toBe('Ticked "Record intro" on card "Video 1"');
    expect(summarize(change({ entityType: "card_tag", action: "delete", tagName: "combat", cardTitle: "Boss fight" }))).toBe(
      'Removed tag "combat" from card "Boss fight"',
    );
    expect(summarize(change({ entityType: "card_link", action: "insert", cardTitle: "Boss fight" }))).toBe(
      'Added a link to card "Boss fight"',
    );
  });

  it("deleting a column with cards says the cards moved", () => {
    expect(summarize(change({ entityType: "board_column", action: "delete", before: { name: "Review" }, rowCount: 4 }))).toBe(
      'Deleted column "Review" and moved its cards',
    );
  });

  it("a permanent delete has no content left to show", () => {
    expect(summarize(change({ action: "delete", before: null }))).toBe("Deleted a card permanently");
  });

  it("marks undo entries", () => {
    expect(summarize(change({ isUndo: true, changedFields: ["archived_at"], after: { title: "X", archived_at: null } }))).toBe(
      'Undo: restored card "X"',
    );
  });

  it("falls back to neutral words when a name is missing", () => {
    expect(summarize(change({ entityType: "card_tag", action: "insert" }))).toBe('Added tag a tag to card a card');
  });
});

describe("parseActorFilter", () => {
  it("accepts user and claude, anything else is everyone", () => {
    expect(parseActorFilter("user")).toBe("user");
    expect(parseActorFilter("claude")).toBe("claude");
    expect(parseActorFilter("others")).toBe("others");
    expect(parseActorFilter("admin")).toBe("all");
    expect(parseActorFilter(["user"])).toBe("all");
  });
});

describe("dayLabel", () => {
  it("says Today and Yesterday, else a short date (with the year only if different)", () => {
    expect(dayLabel("2026-12-01", "2026-12-01")).toBe("Today");
    expect(dayLabel("2026-11-30", "2026-12-01")).toBe("Yesterday");
    expect(dayLabel("2026-11-28", "2026-12-01")).toBe("28 Nov");
    expect(dayLabel("2025-11-28", "2026-12-01")).toBe("28 Nov 2025");
  });
});

describe("comments and change kinds", () => {
  it("says a comment was added, edited or deleted, never what it said", () => {
    const comment = { entityType: "card_comment", cardTitle: "Boss fight" } as const;
    expect(summarize(change({ ...comment, action: "insert" }))).toBe('Commented on card "Boss fight"');
    expect(summarize(change({ ...comment, action: "update", changedFields: ["body", "edited_at"] }))).toBe(
      'Edited a comment on card "Boss fight"',
    );
    expect(summarize(change({ ...comment, action: "delete" }))).toBe('Deleted a comment on card "Boss fight"');
  });

  it("picks an icon kind for each change", () => {
    expect(changeKind({ entityType: "card_comment", action: "insert", changedFields: [] })).toBe("comment");
    expect(changeKind({ entityType: "card", action: "update", changedFields: ["column_id"] })).toBe("move");
    expect(changeKind({ entityType: "card", action: "update", changedFields: ["title"] })).toBe("rename");
    expect(changeKind({ entityType: "card", action: "update", changedFields: ["archived_at"] })).toBe("archive");
    expect(changeKind({ entityType: "card", action: "delete", changedFields: [] })).toBe("delete");
  });
});
