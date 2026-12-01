"use client";

import { AlertTriangle, CalendarClock, Clock } from "lucide-react";

import { dueState, type DueState } from "@/lib/due-dates";
import { formatEstimate } from "@/lib/estimate";
import { useToday } from "@/lib/use-today";
import { PALETTE, type PaletteColor } from "@/lib/schemas/boards";
import type { Priority } from "@/lib/schemas/cards";
import { cn } from "@/lib/utils";

/** Small colored labels used on card tiles and in the details panel. */

const TAG_STYLE: Record<PaletteColor, string> = {
  slate: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  red: "bg-red-500/15 text-red-700 dark:text-red-300",
  orange: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  amber: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  green: "bg-green-600/15 text-green-800 dark:text-green-300",
  teal: "bg-teal-600/15 text-teal-800 dark:text-teal-300",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  indigo: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  pink: "bg-pink-500/15 text-pink-700 dark:text-pink-300",
};

export function TagChip({ name, color, className }: { name: string; color: string; className?: string }) {
  const style = (PALETTE as readonly string[]).includes(color) ? TAG_STYLE[color as PaletteColor] : TAG_STYLE.slate;
  return (
    <span className={cn("inline-flex max-w-full items-center truncate rounded px-1.5 py-0.5 text-xs font-medium", style, className)}>
      {name}
    </span>
  );
}

const PRIORITY_STYLE: Record<Exclude<Priority, "none">, string> = {
  low: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  medium: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  high: "bg-red-500/15 text-red-700 dark:text-red-300",
};

export function PriorityPill({ priority }: { priority: Priority }) {
  if (priority === "none") return null;
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium capitalize", PRIORITY_STYLE[priority])}>
      {priority}
    </span>
  );
}

export function BlockedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">
      <AlertTriangle className="size-3" aria-hidden="true" /> Blocked
    </span>
  );
}

// --- Due dates ----------------------------------------------------------------

const DUE_STYLE: Record<DueState, string> = {
  overdue: "bg-red-500/15 text-red-700 dark:text-red-300",
  soon: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  later: "bg-muted text-muted-foreground",
};

const DUE_LABEL: Record<DueState, string> = { overdue: "Overdue", soon: "Due soon", later: "Due" };

export function DueDateChip({ dueDate }: { dueDate: string }) {
  // null on the server (unknown time zone): the warning color is added in the browser.
  const today = useToday();
  const state = today ? dueState(dueDate, today) : "later";
  // Fixed format and time zone, so server and browser print the same text.
  const label = new Date(`${dueDate}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium", DUE_STYLE[state])}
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
  return (
    <span className="inline-flex items-center gap-1 tabular-nums" title="Estimate">
      <Clock className="size-3" aria-hidden="true" />
      <span className="sr-only">Estimate </span>
      {formatEstimate(minutes)}
    </span>
  );
}
