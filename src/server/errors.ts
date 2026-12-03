import "server-only";

/**
 * Turns database errors into sentences a person can act on. The database
 * raises short codes (e.g. CB_LIMIT_BOARDS, see supabase/migrations/...) with
 * a human "detail"; Postgres itself uses numeric codes such as 23505.
 * Anything unexpected becomes a generic message: internal details are never
 * shown to the user (they would help an attacker more than the user).
 */

type DbError = { message?: string; details?: string | null; code?: string } | null | undefined;

const KNOWN: Record<string, string> = {
  CB_LIMIT_BOARDS: "You can have at most 20 boards (archived ones count too).",
  CB_LIMIT_COLUMNS: "A board can have at most 12 columns.",
  CB_LIMIT_TAGS: "A board can have at most 30 tags.",
  CB_LIMIT_CARDS: "A board can have at most 500 cards (archived ones count too).",
  CB_LIMIT_INBOX: "The inbox can hold at most 200 cards.",
  CB_LIMIT_CHECKLIST: "A card can have at most 20 checklist items.",
  CB_LIMIT_LINKS: "A card can have at most 10 links.",
  CB_COLUMN_NOT_EMPTY: "Move or delete all cards in this column (archived ones too) before removing it.",
  CB_MIN_COLUMNS: "A board needs at least 2 columns.",
  CB_UNDO_CONFLICT: "This item changed after that change. Undo the newer change first.",
  CB_ALREADY_UNDONE: "That change was already undone.",
  CB_UNDO_NOT_ALLOWED: "This change cannot be undone.",
  CB_NOT_ARCHIVED: "Archive it first; permanent delete is only possible from the archive.",
  CB_RATE_LIMIT: "Too many changes in a short time. Try again in a minute.",
  CB_NOT_FOUND: "Not found. It may have been deleted.",
  CB_INVALID_MOVE: "Pick another column on the same board.",
  CB_FORBIDDEN: "This action is not allowed.",
  CB_LIMIT_ATTACHMENTS: "A card can have at most 5 attachments.",
  CB_LIMIT_STORAGE: "Your files can take up at most 500 MB. Remove some attachments first.",
  CB_UPLOAD_MISSING: "The upload did not finish. Try again.",
  CB_FILE_TOO_BIG: "A photo can be at most 5 MB.",
  CB_LIMIT_COMMENTS: "A card can have at most 200 comments.",
  CB_INVITE_SELF: "You are already on this board.",
  CB_ALREADY_MEMBER: "That person is already on this board.",
  CB_ALREADY_INVITED: "That address already has an open invitation.",
  CB_LIMIT_MEMBERS: "A board can be shared with at most 10 people.",
  CB_NOT_ON_BOARD: "Only people on this board can be assigned.",
  CB_LIMIT_ASSIGNEES: "A card can have at most 5 people assigned.",
  CB_NOT_AUTHENTICATED: "Please sign in again.",
  CB_LIMIT_TIME_ENTRIES: "A card can have at most 1,000 time entries.",
  CB_TIME_IN_FUTURE: "Time can only be added for the past.",
  CB_CARD_ARCHIVED: "Restore the card before duplicating it.",
  CB_OTHER_OWNER: "A card can only move to boards that belong to the same person.",
};

export function friendlyDbError(error: DbError, fallback = "Something went wrong. Try again."): string {
  if (!error) return fallback;
  const code = error.message ?? "";
  if (KNOWN[code]) return KNOWN[code];
  if (error.code === "23505") return "That name is already used here.";
  if (error.code === "23514") return "Some of the values are not allowed.";
  // Log for the developer, without user content (privacy rule in CLAUDE.md).
  console.error("Unexpected database error", { code: error.code, message: code.slice(0, 120) });
  return fallback;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };
