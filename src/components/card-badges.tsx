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
  slate: "bg-pal-slate-soft text-pal-slate-text",
  red: "bg-pal-red-soft text-pal-red-text",
  orange: "bg-pal-orange-soft text-pal-orange-text",
  amber: "bg-pal-amber-soft text-pal-amber-text",
  green: "bg-pal-green-soft text-pal-green-text",
  teal: "bg-pal-teal-soft text-pal-teal-text",
  blue: "bg-pal-blue-soft text-pal-blue-text",
  indigo: "bg-pal-indigo-soft text-pal-indigo-text",
  violet: "bg-pal-violet-soft text-pal-violet-text",
  pink: "bg-pal-pink-soft text-pal-pink-text",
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
  low: "bg-pal-blue-soft text-pal-blue-text",
  medium: "bg-pal-amber-soft text-pal-amber-text",
  high: "bg-pal-red-soft text-pal-red-text",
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
    <span className="inline-flex items-center gap-1 rounded bg-pal-red-soft px-1.5 py-0.5 text-xs font-medium text-pal-red-text">
      <AlertTriangle className="size-3" aria-hidden="true" /> Blocked
    </span>
  );
}

// --- Due dates ----------------------------------------------------------------

const DUE_STYLE: Record<DueState, string> = {
  overdue: "bg-pal-red-soft text-pal-red-text",
  soon: "bg-pal-amber-soft text-pal-amber-text",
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
