"use client";

import { CalendarClock, CalendarDays, Clock, Inbox, OctagonAlert } from "lucide-react";
import Link from "next/link";

import { BlockedBadge, DueDateChip, PriorityPill } from "@/components/card-badges";
import { useI18n } from "@/i18n/client";
import { splitDeadlines } from "@/lib/deadlines";
import { dueState } from "@/lib/due-dates";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import type { DueCard } from "@/server/services/cards";

import { DEADLINES_ID, Panel, PanelEmpty } from "./panel";

/** How many cards each group shows; the rest are a count with a link. */
const SHOW = 6;
/** How many "Next up" cards to show when nothing is due soon. */
const NEXT_UP = 5;

/**
 * Overdue and due-within-2-days cards across all boards and the inbox.
 * "Overdue" is decided here in the browser, with the viewer's own date
 * (the server does not know the viewer's time zone). When nothing is overdue
 * or due soon, it shows "Next up": the nearest cards due later (`next`).
 */
export function DeadlinesPanel({ cards, next }: { cards: DueCard[]; next: DueCard[] }) {
  const { t } = useI18n();
  const today = useToday();
  const { overdue, soon } = today ? splitDeadlines(cards, today) : { overdue: [], soon: [] };
  const later = today ? next.filter((card) => dueState(card.dueDate, today) === "later").slice(0, NEXT_UP) : [];

  return (
    <Panel title={t.dashboard.deadlines} icon={CalendarClock} id={DEADLINES_ID}>
      {today === null ? (
        // First render (and on the server): the date is not known yet.
        <p className="py-6 text-center text-sm text-muted-foreground">{t.dashboard.checkingDates}</p>
      ) : overdue.length === 0 && soon.length === 0 && later.length === 0 ? (
        <PanelEmpty>{t.dashboard.nothingDue}</PanelEmpty>
      ) : overdue.length === 0 && soon.length === 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t.dashboard.nothingSoonNextUp}</p>
          <Group title={t.dashboard.nextUp} tone="later" cards={later} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {overdue.length > 0 && <Group title={t.dashboard.overdue} tone="overdue" cards={overdue} />}
          {soon.length > 0 && <Group title={t.dashboard.dueSoon} tone="soon" cards={soon} />}
        </div>
      )}
    </Panel>
  );
}

const TONE = {
  overdue: {
    pill: "bg-pal-red-soft text-pal-red-text",
    row: "bg-pal-red-soft/60 hover:bg-pal-red-soft",
    icon: OctagonAlert,
  },
  soon: {
    pill: "bg-pal-amber-soft text-pal-amber-text",
    row: "bg-pal-amber-soft/60 hover:bg-pal-amber-soft",
    icon: Clock,
  },
  later: {
    pill: "bg-muted text-muted-foreground",
    row: "bg-muted/50 hover:bg-muted",
    icon: CalendarDays,
  },
} as const;

function Group({ title, tone, cards }: { title: string; tone: keyof typeof TONE; cards: DueCard[] }) {
  const { t } = useI18n();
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
                    <Inbox className="size-3" aria-hidden="true" /> {t.common.inbox}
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
      {more > 0 && <p className="text-xs text-muted-foreground">{t.dashboard.andMore(more)}</p>}
    </div>
  );
}
