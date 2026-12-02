"use client";

import { CalendarClock, Inbox } from "lucide-react";
import Link from "next/link";

import { BlockedBadge, DueDateChip, PriorityPill } from "@/components/card-badges";
import { splitDeadlines } from "@/lib/deadlines";
import { useToday } from "@/lib/use-today";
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
          {overdue.length > 0 && <Group title="Overdue" tone="text-red-700 dark:text-red-400" cards={overdue} />}
          {soon.length > 0 && <Group title="Due soon" tone="text-amber-800 dark:text-amber-300" cards={soon} />}
        </div>
      )}
    </Panel>
  );
}

function Group({ title, tone, cards }: { title: string; tone: string; cards: DueCard[] }) {
  const shown = cards.slice(0, SHOW);
  const more = cards.length - shown.length;
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className={`text-xs font-semibold tracking-wide uppercase ${tone}`}>
        {title} <span className="tabular-nums">({cards.length})</span>
      </h3>
      <ul className="flex flex-col divide-y rounded-xl border">
        {shown.map((card) => (
          <li key={card.id}>
            <Link
              href={card.board ? `/boards/${card.board.id}?card=${card.id}` : `/inbox?card=${card.id}`}
              className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <span className="min-w-0 flex-1 truncate font-medium">{card.title}</span>
              <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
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
