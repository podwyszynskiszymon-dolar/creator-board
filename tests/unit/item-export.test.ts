import { describe, expect, it } from "vitest";

import {
  boardJson,
  boardMarkdown,
  cardMarkdown,
  exportFileName,
  parseExportFormat,
  type ExportedBoard,
  type ExportedCard,
} from "@/lib/item-export";

/** Made-up data only. */
function card(overrides: Partial<ExportedCard> = {}): ExportedCard {
  return {
    ref: "GAM-012",
    title: "Boss fight",
    description: "",
    column: "To do",
    priority: "none",
    dueDate: null,
    estimateMinutes: null,
    trackedMinutes: 0,
    blockedReason: null,
    tags: [],
    assignees: [],
    checklist: [],
    links: [],
    comments: [],
    attachments: [],
    archived: false,
    createdAt: "2026-12-01T10:00:00Z",
    updatedAt: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

describe("card Markdown", () => {
  it("writes the heading, facts, checklist, links, attachments and comments", () => {
    const md = cardMarkdown(
      card({
        priority: "high",
        dueDate: "2026-12-08",
        estimateMinutes: 150,
        trackedMinutes: 95,
        tags: ["fight"],
        assignees: ["Alex"],
        description: "Phase one.",
        blockedReason: "Waiting for art",
        checklist: [
          { text: "Stats", done: true },
          { text: "Attacks", done: false },
        ],
        links: [{ url: "https://example.com/doc", label: "Design doc" }],
        attachments: [{ name: "plan.pdf", kind: "pdf", sizeBytes: 2 * 1024 * 1024 }],
        comments: [{ author: "Alex", writtenBy: "claude", text: "Looks good.\nShip it.", createdAt: "2026-12-02T09:00:00Z", edited: true }],
      }),
      1,
    );
    expect(md).toContain("# GAM-012 · Boss fight");
    expect(md).toContain("Status: To do · Priority: High · Due: 8 Dec 2026 · Estimate: 2h 30m · Tracked: 1h 35m · Tags: fight · Assigned: Alex");
    expect(md).toContain("> **Blocked:** Waiting for art");
    expect(md).toContain("**Checklist (1/2)**");
    expect(md).toContain("- [x] Stats");
    expect(md).toContain("- [ ] Attacks");
    expect(md).toContain("- Design doc: <https://example.com/doc>");
    expect(md).toContain("- plan.pdf (PDF, 2.0 MB)");
    expect(md).toContain("- **Claude (via Alex)**, 2 Dec 2026 (edited):\n  Looks good.\n  Ship it.");
  });

  it("keeps a title with line breaks on one heading line", () => {
    expect(cardMarkdown(card({ title: "Two\nlines", ref: null }), 3).split("\n")[0]).toBe("### Two lines");
  });
});

describe("board export", () => {
  const board: ExportedBoard = {
    name: "Game",
    key: "GAM",
    tags: ["fight"],
    people: [
      { name: "Alex", role: "owner" },
      { name: "Sam", role: "editor" },
    ],
    columns: [
      { name: "To do", cards: [card()] },
      { name: "Done", cards: [] },
    ],
  };

  it("groups cards under their column in Markdown", () => {
    const md = boardMarkdown(board, "2026-12-02T12:00:00Z");
    expect(md.startsWith("# Game\n")).toBe(true);
    expect(md).toContain("People: Alex (owner), Sam (editor)");
    expect(md).toContain("## To do (1)\n\n### GAM-012 · Boss fight");
    expect(md).toContain("## Done (0)\n\n_No cards._");
  });

  it("labels the JSON file", () => {
    expect(boardJson(board, "2026-12-02T12:00:00Z")).toMatchObject({ format: "creator-board-item-export", kind: "board" });
  });
});

describe("file names and formats", () => {
  it("makes a safe file name from any title", () => {
    expect(exportFileName("Game: Boss fight!", "2026-12-02T12:00:00Z", "md")).toBe("game-boss-fight-2026-12-02.md");
    expect(exportFileName('"; evil', "2026-12-02T12:00:00Z", "json")).toBe("evil-2026-12-02.json");
    expect(exportFileName("???", "2026-12-02T12:00:00Z", "md")).toBe("export-2026-12-02.md");
  });

  it("defaults to Markdown", () => {
    expect(parseExportFormat("json")).toBe("json");
    expect(parseExportFormat("md")).toBe("md");
    expect(parseExportFormat(null)).toBe("md");
    expect(parseExportFormat("html")).toBe("md");
  });
});
