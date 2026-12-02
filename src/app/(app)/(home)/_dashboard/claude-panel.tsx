"use client";

import { Bot } from "lucide-react";

import {
  changesLabel,
  dayLabel,
  dayOf,
  describeStats,
  summarize,
  type ActivityEntry,
  type ActivityStats,
} from "@/lib/activity";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

import { Panel } from "./panel";

/**
 * What Claude did lately: this week's numbers and its latest changes, in the
 * same words as the Activity page (Undo lives there), one line each (the full
 * sentence shows on hover). With no Claude activity
 * at all, a short guide to connecting Claude instead.
 */
export function ClaudePanel({
  week,
  latest,
  connectorUrl,
  className,
}: {
  week: ActivityStats;
  latest: ActivityEntry[];
  connectorUrl: string;
  className?: string;
}) {
  // Days and times in the viewer's time zone (UTC until the page has loaded, like Activity).
  const today = useToday();
  const local = today !== null;
  const breakdown = describeStats(week);

  return (
    <Panel
      title="Claude"
      icon={Bot}
      link={latest.length > 0 ? { href: "/activity?who=claude", label: "All" } : undefined}
      className={className}
    >
      {latest.length === 0 ? (
        <div className="flex flex-col gap-2 text-sm text-muted-foreground">
          <p>
            Claude has not changed anything yet. To let it work on your boards, add this address as a custom connector
            in claude.ai (Settings → Connectors):
          </p>
          <code className="rounded-lg bg-muted px-3 py-2 text-xs break-all text-foreground select-all">
            {connectorUrl}
          </code>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            This week: <span className="font-semibold tabular-nums">{changesLabel(week.changes)}</span>
            {breakdown && <span className="text-muted-foreground"> ({breakdown})</span>}
          </p>
          <ul className="flex flex-col divide-y rounded-xl border">
            {latest.map((entry) => {
              const time = new Date(entry.createdAt).toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: local ? undefined : "UTC",
              });
              const day = dayLabel(dayOf(entry.createdAt, local), today ?? new Date().toISOString().slice(0, 10));
              const sentence = summarize(entry);
              return (
                <li key={entry.txId} className="flex min-w-0 flex-col gap-0.5 px-3 py-2">
                  <span
                    title={sentence}
                    className={cn("truncate text-sm", entry.undone && "text-muted-foreground line-through")}
                  >
                    {sentence}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {day} · <time dateTime={entry.createdAt}>{time}</time>
                    {entry.boardName && ` · ${entry.boardName}`}
                    {entry.undone && " · undone"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}
