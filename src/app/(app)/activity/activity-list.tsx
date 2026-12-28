"use client";

import { RotateCcw } from "lucide-react";
import { useTransition } from "react";

import { ActorBadge } from "@/components/actor-badge";
import { ChangeKindTile } from "@/components/change-kind-tile";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { changeKind, dayLabel, dayOf, summarize, type ActivityEntry } from "@/lib/activity";
import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

import { undoAction } from "../actions";

/**
 * The changes, grouped under day headings. Days and times use the viewer's
 * time zone, which only the browser knows: the server (and the first browser
 * render) use UTC, then React switches to local time right after loading.
 */
export function ActivityList({ entries }: { entries: ActivityEntry[] }) {
  const { locale } = useI18n();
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
        <section key={group.day} aria-labelledby={`day-${group.day}`} className="flex flex-col gap-3">
          <h2 id={`day-${group.day}`} className="text-sm font-semibold text-muted-foreground">
            {dayLabel(group.day, today ?? new Date().toISOString().slice(0, 10), locale)}
          </h2>
          {/* The rail: a thin line on the left with a dot per change (hidden on phones to save width). */}
          <ul className="relative flex flex-col gap-2 sm:pl-7 sm:before:absolute sm:before:top-2 sm:before:bottom-2 sm:before:left-[7px] sm:before:w-px sm:before:bg-border">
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
  const { t, locale } = useI18n();
  const [undoing, startUndo] = useTransition();
  const toast = useToast();
  const sentence = summarize(entry, locale);

  function undo() {
    startUndo(async () => {
      // The database re-checks everything: owner, not undone yet, nothing changed since.
      const result = await undoAction(entry.txId);
      toast(result.error ? { message: result.error, tone: "error" } : { message: t.common.undone, tone: "default" });
    });
  }

  const time = new Date(entry.createdAt).toLocaleTimeString(INTL_LOCALE[locale], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: local ? undefined : "UTC",
  });

  return (
    <li className="relative flex flex-col gap-2 rounded-2xl bg-card px-4 py-3 shadow-panel sm:flex-row sm:items-center sm:gap-3 dark:border">
      <span
        aria-hidden="true"
        className="absolute top-1/2 -left-[25px] hidden size-2 -translate-y-1/2 rounded-full bg-muted-foreground/40 ring-4 ring-background sm:block"
      />
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <ChangeKindTile kind={changeKind(entry)} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className={cn("text-sm break-words", entry.undone && "text-muted-foreground line-through")}>{sentence}</p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <ActorBadge actor={entry.actor} person={entry.person} />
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
                <span>{t.activity.undoneTag}</span>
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
          aria-label={t.activity.undoLabel(sentence)}
          className="self-start rounded-lg max-sm:ml-12 max-sm:h-10 sm:h-9 sm:self-center"
        >
          <RotateCcw aria-hidden="true" /> {undoing ? t.common.undoing : t.common.undo}
        </Button>
      )}
    </li>
  );
}

