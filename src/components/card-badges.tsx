"use client";

import { AlertTriangle, CalendarClock, Clock, Flag } from "lucide-react";

import { DOT_COLOR } from "@/components/board-icon";

import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";

import { dueState, type DueState } from "@/lib/due-dates";
import { formatEstimate } from "@/lib/estimate";
import { useToday } from "@/lib/use-today";
import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import type { Priority } from "@/lib/schemas/cards";
import { cn } from "@/lib/utils";

/**
 * Small labels used on card tiles and in the details panel. Calm by design:
 * a tag is a colour dot with plain text, and only warnings (blocked, overdue,
 * due soon) get a soft coloured fill, so they stand out.
 */

export function TagChip({ name, color, className }: { name: string; color: string; className?: string }) {
  const dot = (PALETTE as readonly string[]).includes(color) ? DOT_COLOR[color as PaletteColor] : DOT_COLOR.slate;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", dot)} />
      <span className="truncate">{name}</span>
    </span>
  );
}

const PRIORITY_STYLE: Record<Exclude<Priority, "none">, string> = {
  low: "text-pal-blue-text",
  medium: "text-pal-amber-text",
  high: "text-pal-red-text",
};

/** A small flag in the priority's colour (no filled box). */
export function PriorityPill({ priority }: { priority: Priority }) {
  const { t } = useI18n();
  if (priority === "none") return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", PRIORITY_STYLE[priority])}>
      <Flag className="size-3" aria-hidden="true" />
      {t.badges.priority[priority]}
    </span>
  );
}

export function BlockedBadge() {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-pal-red-soft px-2 py-0.5 text-xs font-medium text-pal-red-text">
      <AlertTriangle className="size-3" aria-hidden="true" /> {t.badges.blocked}
    </span>
  );
}

// --- Due dates ----------------------------------------------------------------

const DUE_STYLE: Record<DueState, string> = {
  overdue: "bg-pal-red-soft text-pal-red-text",
  soon: "bg-pal-amber-soft text-pal-amber-text",
  later: "text-muted-foreground",
};

export function DueDateChip({ dueDate }: { dueDate: string }) {
  const { t, locale } = useI18n();
  const DUE_LABEL: Record<DueState, string> = { overdue: t.badges.overdue, soon: t.badges.dueSoon, later: t.badges.due };
  // null on the server (unknown time zone): the warning color is added in the browser.
  const today = useToday();
  const state = today ? dueState(dueDate, today) : "later";
  // Fixed format and time zone, so server and browser print the same text.
  const label = new Date(`${dueDate}T00:00:00Z`).toLocaleDateString(INTL_LOCALE[locale], {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", DUE_STYLE[state])}
      title={`${DUE_LABEL[state]}: ${dueDate}`}
    >
      <CalendarClock className="size-3" aria-hidden="true" />
      <span className="sr-only">{DUE_LABEL[state]} </span>
      {label}
    </span>
  );
}

/** Planned effort, e.g. "1h 30m". Neutral color: an estimate is information, not a warning. */
export function EstimateChip({ minutes }: { minutes: number }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1 tabular-nums" title={t.badges.estimate}>
      <Clock className="size-3" aria-hidden="true" />
      <span className="sr-only">{t.badges.estimate} </span>
      {formatEstimate(minutes)}
    </span>
  );
}
