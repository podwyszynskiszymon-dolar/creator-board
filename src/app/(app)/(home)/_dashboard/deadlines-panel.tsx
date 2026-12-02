"use client";

import { CalendarClock, Clock, Inbox, OctagonAlert } from "lucide-react";
import Link from "next/link";

import { BlockedBadge, DueDateChip, PriorityPill } from "@/components/card-badges";
import { splitDeadlines } from "@/lib/deadlines";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import type { DueCard } from "@/server/services/cards";

import { Panel, PanelEmpty } from "./panel";

/** How many cards each group shows; the rest are a count with a link. */
const SHOW = 6;

/**
 * Overdue and due-within-2-days cards across all boards and the inbox.
 * "Overdue" is decided here in the browser, with the viewer's own date
 * (the server does not know the viewer's time zone).
 */
export function DeadlinesPanel({ cards }: { cards: DueCard[] }) {
  const today = useToday();
  const { overdue, soon } = today ? splitDeadlines(cards, today) : { overdue: [], soon: [] };

  return (
    <Panel title="Deadlines" icon={CalendarClock}>
      {today === null ? (
        // First render (and on the server): the date is not known yet.
        <p className="py-6 text-center text-sm text-muted-foreground">Checking dates…</p>
      ) : overdue.length === 0 && soon.length === 0 ? (
        <PanelEmpty>Nothing overdue and nothing due in the next 2 days.</PanelEmpty>
      ) : (
        <div className="flex flex-col gap-4">
          {overdue.length > 0 && <Group title="Overdue" tone="overdue" cards={overdue} />}
          {soon.length > 0 && <Group title="Due soon" tone="soon" cards={soon} />}
        </div>
      )}
    </Panel>
  );
}

const TONE = {
  overdue: {
    pill: "bg-red-500/10 text-red-700 dark:text-red-300",
    row: "bg-red-500/[0.06] hover:bg-red-500/10",
    icon: OctagonAlert,
  },
  soon: {
    pill: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
    row: "bg-amber-500/[0.06] hover:bg-amber-500/10",
    icon: Clock,
  },
} as const;

function Group({ title, tone, cards }: { title: string; tone: keyof typeof TONE; cards: DueCard[] }) {
  const shown = cards.slice(0, SHOW);
  const more = cards.length - shown.length;
  const style = TONE[tone];
  return (
    <div className="flex flex-col gap-2">
      <h3 className={cn("flex items-center gap-1.5 self-start rounded-md px-2 py-1 text-sm font-medium", style.pill)}>
        <style.icon className="size-3.5" aria-hidden="true" />
        {title} <span className="tabular-nums">({cards.length})</span>
      </h3>
      <ul className="flex flex-col gap-1.5">
        {shown.map((card) => (
          <li key={card.id}>
            <Link
              href={card.board ? `/boards/${card.board.id}?card=${card.id}` : `/inbox?card=${card.id}`}
              className={cn(
                "flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-4 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                style.row,
              )}
            >
              <span className="min-w-0 flex-1 truncate font-semibold">{card.title}</span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                {card.board ? (
                  <span className="max-w-32 truncate">{card.board.name}</span>
                ) : (
                  <span className="flex items-center gap-1">
                    <Inbox className="size-3" aria-hidden="true" /> Inbox
                  </span>
                )}
                <PriorityPill priority={card.priority} />
                {card.blocked && <BlockedBadge />}
                <DueDateChip dueDate={card.dueDate} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-xs text-muted-foreground">and {more} more</p>}
    </div>
  );
}
