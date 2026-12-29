"use client";

import { AlertTriangle, CalendarClock, Clock, Flag } from "lucide-react";

import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";

import { dueState, type DueState } from "@/lib/due-dates";
import { formatEstimate } from "@/lib/estimate";
import { asPaletteColor, SOFT_TEXT } from "@/lib/palette-styles";
import { useToday } from "@/lib/use-today";
import type { Priority } from "@/lib/schemas/cards";
import { cn } from "@/lib/utils";

/**
 * Small labels used on card tiles, lists and in the details panel. Tags are
 * filled chips in their own colour; priority, dates and times are plain text with
 * a small icon. Only overdue and blocked are filled too, so they stand out.
 */

export function TagChip({
  name,
  color,
  className,
}: {
  name: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-mini px-2 py-0.5 text-xs font-semibold",
        SOFT_TEXT[asPaletteColor(color) ?? "slate"],
        className,
      )}
    >
      <span className="truncate">{name}</span>
    </span>
  );
}

const PRIORITY_FLAG: Record<Exclude<Priority, "none">, string> = {
  low: "text-pal-blue",
  medium: "text-pal-amber",
  high: "text-pal-red",
};

/** The priority with a small flag in its colour. */
export function PriorityPill({ priority }: { priority: Priority }) {
  const { t } = useI18n();
  if (priority === "none") return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"
    >
      <Flag className={cn("size-3", PRIORITY_FLAG[priority])} aria-hidden="true" />
      {t.badges.priority[priority]}
    </span>
  );
}

export function BlockedBadge() {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1 rounded-mini bg-pal-red-soft px-1.5 py-0.5 text-xs font-medium text-pal-red-text">
      <AlertTriangle className="size-3" aria-hidden="true" /> {t.badges.blocked}
    </span>
  );
}

// --- Due dates ----------------------------------------------------------------

const DUE_STYLE: Record<DueState, string> = {
  overdue: "rounded-mini bg-pal-red-soft px-1.5 py-0.5 font-medium text-pal-red-text",
  soon: "text-pal-amber-text",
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
      className={cn("inline-flex items-center gap-1 text-xs", DUE_STYLE[state])}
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
