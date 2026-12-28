/**
 * The Activity page's wording: turns one change (as returned by the database
 * function public.activity_feed) into a short sentence. Pure functions only,
 * so they are easy to unit-test and safe to use on the server and in the browser.
 *
 * Names and titles come from the user's own content. They are returned as plain
 * text inside the sentence and React renders them as text, never as HTML.
 */

import { describeStatsPl, summarizePl } from "@/i18n/activity-pl";
import { INTL_LOCALE, plural as plPlural, type Locale } from "@/i18n/locales";

/**
 * Who made the changes: everyone, you yourself ("user", kept for old links),
 * anyone else on your shared boards (Claude working for them included), or
 * Claude for anyone.
 */
export const ACTOR_FILTERS = ["all", "user", "others", "claude"] as const;
export type ActorFilter = (typeof ACTOR_FILTERS)[number];

/** ?who=user / ?who=others / ?who=claude; anything else means everyone. */
export function parseActorFilter(value: unknown): ActorFilter {
  return value === "user" || value === "others" || value === "claude" ? value : "all";
}

/** How far back the Activity page looks. The log itself keeps 30 days. */
export const ACTIVITY_RANGES = ["24h", "7d", "30d"] as const;
export type ActivityRange = (typeof ACTIVITY_RANGES)[number];


/** ?range=24h / ?range=7d; anything else means the whole 30 days. */
export function parseActivityRange(value: unknown): ActivityRange {
  return value === "24h" || value === "7d" ? value : "30d";
}

/**
 * The oldest moment a range includes. Counted in hours from now, not calendar
 * days, because the server does not know the viewer's time zone.
 */
export function rangeStart(range: ActivityRange, now: Date): Date {
  const hours = range === "24h" ? 24 : range === "7d" ? 7 * 24 : 30 * 24;
  return new Date(now.getTime() - hours * 3_600_000);
}

/** What kind of change an entry is, for its icon. */
export type ChangeKind = "board" | "column" | "tag" | "checklist" | "link" | "photo" | "create" | "move" | "archive" | "rename" | "edit" | "delete" | "comment";

export function changeKind(entry: Pick<ActivityEntry, "entityType" | "action" | "changedFields">): ChangeKind {
  switch (entry.entityType) {
    case "board":
      return "board";
    case "board_column":
      return "column";
    case "tag":
    case "card_tag":
      return "tag";
    case "checklist_item":
      return "checklist";
    case "card_link":
      return "link";
    case "card_comment":
      return "comment";
    case "card_photo":
      return "photo";
  }
  if (entry.action === "insert") return "create";
  if (entry.action === "delete") return "delete";
  const fields = entry.changedFields;
  if (fields.includes("archived_at")) return "archive";
  if (fields.includes("column_id") || fields.includes("board_id")) return "move";
  if (fields.length === 1 && fields[0] === "title") return "rename";
  return "edit";
}

/** A row snapshot from the log (long text removed). Values are whatever the row held. */
export type Snapshot = Record<string, unknown> | null;

/** One change on the Activity page. */
/** Someone else who changed something on a shared board, as the Activity views show them. */
export type ActivityPerson = { name: string | null; avatarUrl: string | null };

export type ActivityEntry = {
  txId: string;
  lastId: number;
  createdAt: string;
  actor: "user" | "claude";
  /**
   * The person who made the change (or for whom Claude made it). null = the
   * viewer themself; a name of null = someone whose name is not known (no
   * display name, or the account is gone).
   */
  person: ActivityPerson | null;
  rowCount: number;
  undone: boolean;
  isUndo: boolean;
  canUndo: boolean;
  entityType: string;
  action: "insert" | "update" | "delete";
  changedFields: string[];
  before: Snapshot;
  after: Snapshot;
  boardName: string | null;
  cardTitle: string | null;
  tagName: string | null;
  fromColumn: string | null;
  toColumn: string | null;
  fromBoard: string | null;
  toBoard: string | null;
};

/** The fields a summary needs; the page passes a whole ActivityEntry. */
export type SummaryInput = Pick<
  ActivityEntry,
  | "entityType"
  | "action"
  | "changedFields"
  | "before"
  | "after"
  | "rowCount"
  | "isUndo"
  | "cardTitle"
  | "tagName"
  | "fromColumn"
  | "toColumn"
  | "toBoard"
>;

export function text(snapshot: Snapshot, key: string): string | null {
  const value = snapshot?.[key];
  return typeof value === "string" ? value : null;
}

function quoted(value: string | null, fallback: string): string {
  return value ? `"${value}"` : fallback;
}

/** Only these fields changed (and at least one did). */
export function onlyChanged(fields: string[], allowed: string[]): boolean {
  return fields.length > 0 && fields.every((field) => allowed.includes(field));
}

/** archived_at went from empty to set (archived) or back (restored). */
export function archiveChange(entry: SummaryInput): "archived" | "restored" | null {
  if (!entry.changedFields.includes("archived_at")) return null;
  return text(entry.after, "archived_at") ? "archived" : "restored";
}

const CARD_FIELD_LABEL: Record<string, string> = {
  description: "description",
  priority: "priority",
  due_date: "due date",
  estimate_minutes: "estimate",
  blocked_reason: "blocked reason",
};

function boardSentence(entry: SummaryInput): string {
  const name = quoted(text(entry.after, "name") ?? text(entry.before, "name"), "a board");
  if (entry.action === "insert") return `Created board ${name}`;
  if (entry.action === "delete") return entry.before ? `Deleted board ${name}` : "Deleted a board permanently";
  const archive = archiveChange(entry);
  if (archive) return `${archive === "archived" ? "Archived" : "Restored"} board ${name}`;
  if (entry.changedFields.includes("name")) {
    return `Renamed board ${quoted(text(entry.before, "name"), "a board")} to ${name}`;
  }
  if (onlyChanged(entry.changedFields, ["position"])) return `Moved board ${name} in the sidebar`;
  if (onlyChanged(entry.changedFields, ["color", "icon"])) return `Changed the look of board ${name}`;
  return `Edited board ${name}`;
}

function columnSentence(entry: SummaryInput): string {
  const name = quoted(text(entry.after, "name") ?? text(entry.before, "name"), "a column");
  if (entry.action === "insert") return `Added column ${name}`;
  if (entry.action === "delete") {
    // Deleting a column with cards moves them in the same change.
    return entry.rowCount > 1 ? `Deleted column ${name} and moved its cards` : `Deleted column ${name}`;
  }
  if (entry.changedFields.includes("name")) {
    return `Renamed column ${quoted(text(entry.before, "name"), "a column")} to ${name}`;
  }
  if (onlyChanged(entry.changedFields, ["position"])) return `Moved column ${name}`;
  if (onlyChanged(entry.changedFields, ["color"])) return `Changed the colour of column ${name}`;
  return `Edited column ${name}`;
}

function tagSentence(entry: SummaryInput): string {
  const name = quoted(text(entry.after, "name") ?? text(entry.before, "name"), "a tag");
  if (entry.action === "insert") return `Created tag ${name}`;
  if (entry.action === "delete") return `Deleted tag ${name}`;
  if (entry.changedFields.includes("name"))
    return `Renamed tag ${quoted(text(entry.before, "name"), "a tag")} to ${name}`;
  if (onlyChanged(entry.changedFields, ["color"])) return `Changed the colour of tag ${name}`;
  return `Edited tag ${name}`;
}

function cardSentence(entry: SummaryInput): string {
  const title = quoted(text(entry.after, "title") ?? text(entry.before, "title"), "a card");
  if (entry.action === "insert") {
    if (text(entry.after, "board_id") === null) return `Added card ${title} to the Inbox`;
    return entry.toColumn ? `Added card ${title} to ${entry.toColumn}` : `Added card ${title}`;
  }
  if (entry.action === "delete") return entry.before ? `Deleted card ${title}` : "Deleted a card permanently";

  const fields = entry.changedFields;
  const archive = archiveChange(entry);
  if (archive) return `${archive === "archived" ? "Archived" : "Restored"} card ${title}`;
  if (fields.includes("board_id")) {
    if (text(entry.before, "board_id") === null)
      return `Moved card ${title} from the Inbox to ${entry.toBoard ?? "a board"}`;
    if (text(entry.after, "board_id") === null) return `Moved card ${title} to the Inbox`;
    return `Moved card ${title} to ${entry.toBoard ?? "another board"}`;
  }
  if (fields.includes("column_id")) {
    return `Moved card ${title} from ${entry.fromColumn ?? "a column"} to ${entry.toColumn ?? "a column"}`;
  }
  if (onlyChanged(fields, ["position"])) {
    // Renumbering a column tidies many positions in one change.
    return entry.rowCount > 1 ? "Tidied the card order in a column" : `Reordered card ${title}`;
  }
  if (fields.includes("title")) return `Renamed card ${quoted(text(entry.before, "title"), "a card")} to ${title}`;
  const labels = fields.map((field) => CARD_FIELD_LABEL[field]).filter((label) => label !== undefined);
  return labels.length > 0 ? `Edited the ${labels.join(", ")} of card ${title}` : `Edited card ${title}`;
}

function childSentence(entry: SummaryInput): string {
  const card = quoted(entry.cardTitle, "a card");
  if (entry.entityType === "card_tag") {
    const tag = quoted(entry.tagName, "a tag");
    return entry.action === "delete" ? `Removed tag ${tag} from card ${card}` : `Added tag ${tag} to card ${card}`;
  }
  if (entry.entityType === "checklist_item") {
    const item = quoted(text(entry.after, "text") ?? text(entry.before, "text"), "an item");
    if (entry.action === "insert") return `Added checklist item ${item} to card ${card}`;
    if (entry.action === "delete") return `Removed checklist item ${item} from card ${card}`;
    if (entry.changedFields.includes("done")) {
      return `${entry.after?.done === true ? "Ticked" : "Unticked"} ${item} on card ${card}`;
    }
    if (onlyChanged(entry.changedFields, ["position"])) return `Reordered the checklist of card ${card}`;
    return `Edited checklist item ${item} on card ${card}`;
  }
  if (entry.entityType === "card_link") {
    if (entry.action === "insert") return `Added a link to card ${card}`;
    if (entry.action === "delete") return `Removed a link from card ${card}`;
    return `Edited a link on card ${card}`;
  }
  if (entry.entityType === "card_comment") {
    // The comment text is never in the feed (left out by the database), only that it happened.
    if (entry.action === "insert") return `Commented on card ${card}`;
    if (entry.action === "delete") return `Deleted a comment on card ${card}`;
    return `Edited a comment on card ${card}`;
  }
  if (entry.entityType === "card_assignee") {
    return entry.action === "delete" ? `Unassigned someone from card ${card}` : `Assigned someone to card ${card}`;
  }
  return "Changed something";
}

/** One sentence that says what the change did, e.g. 'Moved card "Boss fight" from To do to Done'. */
export function summarize(entry: SummaryInput, locale: Locale = "en"): string {
  if (locale === "pl") return summarizePl(entry);
  const sentence =
    entry.entityType === "board"
      ? boardSentence(entry)
      : entry.entityType === "board_column"
        ? columnSentence(entry)
        : entry.entityType === "tag"
          ? tagSentence(entry)
          : entry.entityType === "card"
            ? cardSentence(entry)
            : childSentence(entry);
  return entry.isUndo ? `Undo: ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}` : sentence;
}

/** "YYYY-MM-DD" of a moment, in the viewer's time zone (or UTC on the server, see useToday). */
export function dayOf(iso: string, local: boolean): string {
  const date = new Date(iso);
  if (!local) return date.toISOString().slice(0, 10);
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** "Today", "Yesterday", or e.g. "28 Nov" / "28 Nov 2025" (Polish: "Dziś", "Wczoraj", "28 lis"). */
export function dayLabel(day: string, today: string, locale: Locale = "en"): string {
  if (day === today) return locale === "pl" ? "Dziś" : "Today";
  const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
  if (day === yesterday) return locale === "pl" ? "Wczoraj" : "Yesterday";
  const date = new Date(`${day}T00:00:00Z`);
  return date.toLocaleDateString(INTL_LOCALE[locale], {
    day: "numeric",
    month: "short",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
    timeZone: "UTC",
  });
}

// --- Weekly numbers (dashboard) ----------------------------------------------

/** One actor's counts from public.activity_stats (migration 17). */
export type ActivityStats = {
  changes: number;
  cardsCreated: number;
  cardsChanged: number;
  cardsMoved: number;
  checklistItemsAdded: number;
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * "4 cards created, 3 changed, 2 moved, 6 checklist items added": only the
 * kinds that happened, in a fixed order. Empty text when nothing did.
 */
export function describeStats(stats: ActivityStats, locale: Locale = "en"): string {
  if (locale === "pl") return describeStatsPl(stats);
  const parts = [
    stats.cardsCreated > 0 && plural(stats.cardsCreated, "card created", "cards created"),
    stats.cardsChanged > 0 && `${stats.cardsChanged} changed`,
    stats.cardsMoved > 0 && `${stats.cardsMoved} moved`,
    stats.checklistItemsAdded > 0 && plural(stats.checklistItemsAdded, "checklist item added", "checklist items added"),
  ].filter((part): part is string => typeof part === "string");
  return parts.join(", ");
}

/** "12 changes" / "1 change" (Polish: "1 zmiana", "3 zmiany", "12 zmian"). */
export function changesLabel(count: number, locale: Locale = "en"): string {
  return locale === "pl" ? `${count} ${plPlural(count, ["zmiana", "zmiany", "zmian"])}` : plural(count, "change", "changes");
}
