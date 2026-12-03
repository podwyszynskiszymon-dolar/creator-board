/**
 * "Download my data": turns the user's rows into one readable JSON document.
 * Pure (no database, no server code), so it is easy to test with made-up rows.
 * The server part that reads the rows is src/server/services/export.ts.
 *
 * Kept out on purpose: storage paths of photos (internal) and user_id fields
 * (always the user's own id). Everything else the app stores about the user
 * is included, including archived items and the last 30 days of history.
 */
import { entryMinutes } from "@/lib/time";


export const EXPORT_FORMAT = "creator-board-export";
export const EXPORT_VERSION = 1;

// --- Input: rows as read from the database (snake_case, as Supabase returns them) ---

export type BoardRow = {
  id: string;
  name: string;
  color: string;
  icon: string;
  position: number;
  archived_at: string | null;
  created_at: string;
  board_columns: { id: string; name: string; color: string | null; position: number }[];
  tags: { id: string; name: string; color: string }[];
};

export type CardRow = {
  id: string;
  board_id: string | null;
  column_id: string | null;
  title: string;
  description: string;
  priority: string;
  due_date: string | null;
  estimate_minutes: number | null;
  blocked_reason: string | null;
  position: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  card_tags: { tag_id: string }[];
  checklist_items: { text: string; done: boolean; position: number }[];
  card_links: { url: string; label: string | null; position: number }[];
  card_attachments: { path: string; size_bytes: number; width: number | null; height: number | null; created_at: string; position: number }[];
  /** Optional so older test fixtures stay valid; the app always reads it. */
  time_entries?: { source: string; started_at: string; ended_at: string | null; note: string | null }[];
};

export type ActivityRow = {
  tx_id: number;
  created_at: string;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before: unknown;
  after: unknown;
  undone_at: string | null;
};

export type ExportInput = {
  email: string | null;
  profile: { theme_mode: string; accent_color: string } | null;
  boards: BoardRow[];
  cards: CardRow[];
  activity: ActivityRow[];
  exportedAt: string;
};

// --- Helpers ---

const byPosition = <T extends { position: number }>(items: T[]) => [...items].sort((a, b) => a.position - b.position);

/** Snapshots in the history hold the user's own id on every row; it adds nothing. */
function withoutUserId(snapshot: unknown): unknown {
  if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) return snapshot;
  return Object.fromEntries(Object.entries(snapshot).filter(([key]) => key !== "user_id"));
}

function exportCard(card: CardRow, columnNames: Map<string, string>, tagNames: Map<string, string>) {
  return {
    id: card.id,
    title: card.title,
    description: card.description,
    column: card.column_id === null ? null : (columnNames.get(card.column_id) ?? null),
    priority: card.priority,
    dueDate: card.due_date,
    estimateMinutes: card.estimate_minutes,
    blockedReason: card.blocked_reason,
    tags: card.card_tags.flatMap(({ tag_id }) => {
      const name = tagNames.get(tag_id);
      return name === undefined ? [] : [name];
    }),
    checklist: byPosition(card.checklist_items).map(({ text, done }) => ({ text, done })),
    links: byPosition(card.card_links).map(({ url, label }) => ({ url, label })),
    // Listed, not included (decided 2026-12-01): name, size and when it was added.
    photos: byPosition(card.card_attachments).map((photo) => ({
      fileName: photo.path.split("/").at(-1) ?? photo.path,
      sizeBytes: photo.size_bytes,
      width: photo.width,
      height: photo.height,
      addedAt: photo.created_at,
    })),
    // Every entry on the card (not who tracked it: other people's ids mean nothing in the file).
    timeEntries: [...(card.time_entries ?? [])]
      .sort((a, b) => a.started_at.localeCompare(b.started_at))
      .map((entry) => ({
        source: entry.source,
        startedAt: entry.started_at,
        endedAt: entry.ended_at,
        minutes: entryMinutes({ startedAt: entry.started_at, endedAt: entry.ended_at }),
        note: entry.note,
      })),
    archivedAt: card.archived_at,
    createdAt: card.created_at,
    updatedAt: card.updated_at,
  };
}

/** The whole export document. */
export function buildExport(input: ExportInput) {
  const cardsByBoard = new Map<string | null, CardRow[]>();
  for (const card of input.cards) {
    const list = cardsByBoard.get(card.board_id) ?? [];
    list.push(card);
    cardsByBoard.set(card.board_id, list);
  }

  const boards = byPosition(input.boards).map((board) => {
    const columns = byPosition(board.board_columns);
    const columnNames = new Map(columns.map((column) => [column.id, column.name]));
    const tagNames = new Map(board.tags.map((tag) => [tag.id, tag.name]));
    // Column order first, then the order within each column, like on the board.
    const columnIndex = new Map(columns.map((column, index) => [column.id, index]));
    const cards = [...(cardsByBoard.get(board.id) ?? [])].sort(
      (a, b) =>
        (columnIndex.get(a.column_id ?? "") ?? 0) - (columnIndex.get(b.column_id ?? "") ?? 0) || a.position - b.position,
    );
    return {
      id: board.id,
      name: board.name,
      color: board.color,
      icon: board.icon,
      archivedAt: board.archived_at,
      createdAt: board.created_at,
      columns: columns.map(({ id, name, color }) => ({ id, name, color })),
      tags: board.tags.map(({ id, name, color }) => ({ id, name, color })),
      cards: cards.map((card) => exportCard(card, columnNames, tagNames)),
    };
  });

  const noNames = new Map<string, string>();
  const inbox = byPosition(cardsByBoard.get(null) ?? []).map((card) => exportCard(card, noNames, noNames));

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: input.exportedAt,
    account: { email: input.email },
    settings: input.profile ? { theme: input.profile.theme_mode, accent: input.profile.accent_color } : null,
    boards,
    inbox,
    // Newest first, like the Activity page. One entry per changed row; rows of
    // one action share a changeId.
    history: [...input.activity]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((row) => ({
        at: row.created_at,
        changeId: String(row.tx_id),
        by: row.actor === "claude" ? "claude" : "you",
        action: row.action,
        itemType: row.entity_type,
        itemId: row.entity_id,
        before: withoutUserId(row.before),
        after: withoutUserId(row.after),
        undoneAt: row.undone_at,
      })),
  };
}

/** "creator-board-export-2026-12-01.json" */
export function exportFileName(exportedAt: string): string {
  return `creator-board-export-${exportedAt.slice(0, 10)}.json`;
}
