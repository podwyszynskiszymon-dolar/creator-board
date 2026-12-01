"use client";

import { Bot, RotateCcw, User } from "lucide-react";
import { useTransition } from "react";

import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { dayLabel, dayOf, summarize, type ActivityEntry } from "@/lib/activity";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

import { undoAction } from "../actions";

/**
 * The changes, grouped under day headings. Days and times use the viewer's
 * time zone, which only the browser knows: the server (and the first browser
 * render) use UTC, then React switches to local time right after loading.
 */
export function ActivityList({ entries }: { entries: ActivityEntry[] }) {
  const today = useToday();
  const local = today !== null;

  const days: { day: string; entries: ActivityEntry[] }[] = [];
  for (const entry of entries) {
    const day = dayOf(entry.createdAt, local);
    const group = days.at(-1);
    if (group?.day === day) group.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }

  return (
    <div className="flex flex-col gap-6">
      {days.map((group) => (
        <section key={group.day} aria-labelledby={`day-${group.day}`} className="flex flex-col gap-2">
          <h2 id={`day-${group.day}`} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {dayLabel(group.day, today ?? new Date().toISOString().slice(0, 10))}
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border bg-card">
            {group.entries.map((entry) => (
              <ActivityItem key={entry.txId} entry={entry} local={local} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ActivityItem({ entry, local }: { entry: ActivityEntry; local: boolean }) {
  const [undoing, startUndo] = useTransition();
  const toast = useToast();
  const sentence = summarize(entry);

  function undo() {
    startUndo(async () => {
      // The database re-checks everything: owner, not undone yet, nothing changed since.
      const result = await undoAction(entry.txId);
      toast(result.error ? { message: result.error, tone: "error" } : { message: "Undone.", tone: "default" });
    });
  }

  const time = new Date(entry.createdAt).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: local ? undefined : "UTC",
  });

  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <ActorBadge actor={entry.actor} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className={cn("text-sm break-words", entry.undone && "text-muted-foreground line-through")}>{sentence}</p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <time dateTime={entry.createdAt}>{time}</time>
            {entry.boardName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{entry.boardName}</span>
              </>
            )}
            {entry.undone && (
              <>
                <span aria-hidden="true">·</span>
                <span>undone</span>
              </>
            )}
          </p>
        </div>
      </div>
      {entry.canUndo && (
        <Button
          variant="outline"
          size="sm"
          disabled={undoing}
          onClick={undo}
          aria-label={`Undo: ${sentence}`}
          className="self-start max-sm:ml-11 max-sm:h-10 sm:self-center"
        >
          <RotateCcw aria-hidden="true" /> {undoing ? "Undoing…" : "Undo"}
        </Button>
      )}
    </li>
  );
}

function ActorBadge({ actor }: { actor: ActivityEntry["actor"] }) {
  const claude = actor === "claude";
  const Icon = claude ? Bot : User;
  return (
    <span
      className={cn(
        "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
        claude ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
      )}
      title={claude ? "Claude" : "You"}
    >
      <Icon className="size-4" aria-hidden="true" />
      <span className="sr-only">{claude ? "Claude:" : "You:"}</span>
    </span>
  );
}
