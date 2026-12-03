/**
 * Export of ONE board or ONE card, as JSON (complete, for backups or other
 * tools) or Markdown (readable, for notes and sharing). Pure functions: the
 * server loads the data (src/server/services/item-export.ts), these only shape
 * it, so they are unit-tested (tests/unit/item-export.test.ts).
 *
 * Attachments are listed by name and size; the files themselves stay in the
 * app (same as "Download my data").
 */

import { DICTIONARIES } from "@/i18n/dictionaries";
import { INTL_LOCALE, type Locale } from "@/i18n/locales";
import type { BoardRole } from "@/lib/schemas/sharing";

export const ITEM_EXPORT_FORMAT = "creator-board-item-export";
export const ITEM_EXPORT_VERSION = 1;
export const EXPORT_FORMATS = ["md", "json"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** ?format=json gives JSON; anything else Markdown. */
export function parseExportFormat(value: string | null): ExportFormat {
  return value === "json" ? "json" : "md";
}

export type ExportedCard = {
  /** "GAM-012", or null for an inbox card. */
  ref: string | null;
  title: string;
  description: string;
  column: string | null;
  priority: "none" | "low" | "medium" | "high";
  dueDate: string | null;
  estimateMinutes: number | null;
  /** Time tracked on the card (stopped entries), in minutes. */
  trackedMinutes: number;
  blockedReason: string | null;
  tags: string[];
  assignees: string[];
  checklist: { text: string; done: boolean }[];
  links: { url: string; label: string | null }[];
  comments: { author: string; writtenBy: "user" | "claude"; text: string; createdAt: string; edited: boolean }[];
  attachments: { name: string; kind: "image" | "pdf"; sizeBytes: number }[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ExportedBoard = {
  name: string;
  key: string;
  columns: { name: string; cards: ExportedCard[] }[];
  tags: string[];
  people: { name: string; role: BoardRole }[];
};

/** The JSON file for one board. */
export function boardJson(board: ExportedBoard, exportedAt: string) {
  return { format: ITEM_EXPORT_FORMAT, version: ITEM_EXPORT_VERSION, kind: "board", exportedAt, board };
}

/** The JSON file for one card (with the board it is on, if any). */
export function cardJson(card: ExportedCard, boardName: string | null, exportedAt: string) {
  return { format: ITEM_EXPORT_FORMAT, version: ITEM_EXPORT_VERSION, kind: "card", exportedAt, board: boardName, card };
}

/** "8 Dec 2026" or "8 gru 2026" (dates are calendar days, so no time zone is involved). */
function day(isoDate: string, locale: Locale): string {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString(INTL_LOCALE[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "2h 30m" */
function estimate(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours}h`, rest > 0 && `${rest}m`].filter(Boolean).join(" ") || "0m";
}

/**
 * Text from the board on one line (titles, names): line breaks would start a
 * new Markdown block, so they become spaces.
 */
function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, " ").trim();
}

/** A card as Markdown, starting at heading level `level` (### inside a board, # on its own). */
export function cardMarkdown(card: ExportedCard, level = 3, locale: Locale = "en"): string {
  const t = DICTIONARIES[locale].markdown;
  const priority = card.priority === "none" ? "" : DICTIONARIES[locale].badges.priority[card.priority];
  const h = "#".repeat(level);
  const lines: string[] = [`${h} ${card.ref ? `${card.ref} · ` : ""}${oneLine(card.title)}`, ""];

  const facts = [
    card.column && `${t.status}: ${oneLine(card.column)}`,
    priority && `${t.priority}: ${priority}`,
    card.dueDate && `${t.due}: ${day(card.dueDate, locale)}`,
    card.estimateMinutes !== null && `${t.estimate}: ${estimate(card.estimateMinutes)}`,
    card.trackedMinutes > 0 && `${t.tracked}: ${estimate(card.trackedMinutes)}`,
    card.tags.length > 0 && `${t.tags}: ${card.tags.map(oneLine).join(", ")}`,
    card.assignees.length > 0 && `${t.assigned}: ${card.assignees.map(oneLine).join(", ")}`,
    card.archived && t.archived,
  ].filter((fact): fact is string => typeof fact === "string" && fact.length > 0);
  if (facts.length > 0) lines.push(facts.join(" · "), "");

  if (card.blockedReason) lines.push(`> **${t.blocked}:** ${oneLine(card.blockedReason)}`, "");
  if (card.description.trim()) lines.push(card.description.trim(), "");

  if (card.checklist.length > 0) {
    const done = card.checklist.filter((item) => item.done).length;
    lines.push(`**${t.checklist} (${done}/${card.checklist.length})**`, "");
    for (const item of card.checklist) lines.push(`- [${item.done ? "x" : " "}] ${oneLine(item.text)}`);
    lines.push("");
  }

  if (card.links.length > 0) {
    lines.push(`**${t.links}**`, "");
    for (const link of card.links) lines.push(`- ${link.label ? `${oneLine(link.label)}: ` : ""}<${link.url}>`);
    lines.push("");
  }

  if (card.attachments.length > 0) {
    lines.push(`**${t.attachments}** ${t.keptIn}`, "");
    for (const file of card.attachments) lines.push(`- ${oneLine(file.name)} (${file.kind === "pdf" ? "PDF" : t.photo}, ${kb(file.sizeBytes)})`);
    lines.push("");
  }

  if (card.comments.length > 0) {
    lines.push(`**${t.comments} (${card.comments.length})**`, "");
    for (const comment of card.comments) {
      const who = comment.writtenBy === "claude" ? t.claudeVia(oneLine(comment.author)) : oneLine(comment.author);
      lines.push(`- **${who}**, ${day(comment.createdAt, locale)}${comment.edited ? t.edited : ""}:`);
      // Indented, so a multi-line comment stays inside its list item.
      for (const line of comment.text.trim().split("\n")) lines.push(`  ${line}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function kb(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** A whole board as Markdown: a section per column, cards in board order. */
export function boardMarkdown(board: ExportedBoard, exportedAt: string, locale: Locale = "en"): string {
  const t = DICTIONARIES[locale].markdown;
  const lines: string[] = [`# ${oneLine(board.name)}`, "", t.exportedOn(day(exportedAt, locale)), ""];
  if (board.people.length > 1) {
    const people = board.people.map((person) => `${oneLine(person.name)} (${t.roles[person.role]})`);
    lines.push(`${t.people}: ${people.join(", ")}`, "");
  }
  for (const column of board.columns) {
    lines.push(`## ${oneLine(column.name)} (${column.cards.length})`, "");
    if (column.cards.length === 0) lines.push(`_${t.noCards}_`, "");
    for (const card of column.cards) lines.push(cardMarkdown(card, 3, locale));
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/**
 * A safe download name: letters, digits and dashes from the title (nothing that
 * could break the Content-Disposition header), plus the date.
 */
export function exportFileName(title: string, exportedAt: string, format: ExportFormat): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .toLowerCase()
    .slice(0, 50);
  return `${slug || "export"}-${exportedAt.slice(0, 10)}.${format}`;
}
