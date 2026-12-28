"use client";

import { Popover } from "@base-ui/react/popover";
import { AlertTriangle, ChartPie, ChevronDown, Inbox } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";

import { useI18n } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n/locales";
import { dueThisWeek } from "@/lib/dashboard-charts";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import { POPUP } from "@/components/ui/menu-styles";
import type { BlockedCard } from "@/server/services/cards";

import type { DueBarDatum } from "./overview-charts";
import { DEADLINES_ID, Panel } from "./panel";

/** A grey block the size of a chart, shown until the chart code has loaded in the browser. */
function ChartPlaceholder({ className }: { className: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-2xl bg-muted motion-reduce:animate-none", className)} />;
}

// Browser only (ssr: false): see the note at the top of overview-charts.tsx (inline styles + CSP).
// It also keeps the chart library out of every page except the Dashboard.
const DoneRing = dynamic(() => import("./overview-charts").then((module) => module.DoneRing), {
  ssr: false,
  loading: () => <ChartPlaceholder className="size-32 rounded-full" />,
});
const DueBars = dynamic(() => import("./overview-charts").then((module) => module.DueBars), {
  ssr: false,
  loading: () => <ChartPlaceholder className="h-32 w-full" />,
});

/**
 * The Dashboard's Overview: how much is done across your boards, what is due
 * this week (day by day, overdue first) and how many cards are blocked (the
 * number opens the list). Charts are drawn in the browser; screen readers get
 * the same numbers as text.
 */
export function OverviewPanel({
  done,
  open,
  dueDates,
  blocked,
  className,
}: {
  done: number;
  open: number;
  dueDates: string[];
  blocked: { cards: BlockedCard[]; total: number } | null;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const today = useToday();
  const total = done + open;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  const bars: DueBarDatum[] = today
    ? dueThisWeek(dueDates, today).map((bar, index) => {
        if (bar.key === "overdue") {
          return { label: t.dashboard.lateShort, title: t.dashboard.lateTitle(bar.count), count: bar.count, overdue: true };
        }
        const date = new Date(`${bar.date}T12:00:00Z`);
        const weekday = date.toLocaleDateString(INTL_LOCALE[locale], { weekday: "short", timeZone: "UTC" });
        const long = date.toLocaleDateString(INTL_LOCALE[locale], {
          weekday: "long",
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        });
        return {
          label: index === 1 ? t.dashboard.todayShort : weekday,
          title: `${long}: ${t.plural.cards(bar.count)}`,
          count: bar.count,
          overdue: false,
        };
      })
    : [];

  const showDeadlines = () =>
    document.getElementById(DEADLINES_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <Panel title={t.dashboard.overview} icon={ChartPie} className={className}>
      <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
        {/* Done vs open */}
        <figure className="flex items-center gap-4 sm:flex-col sm:gap-3">
          <div className="relative grid size-32 shrink-0 place-items-center">
            <div className="absolute inset-0">
              <DoneRing done={done} open={open} />
            </div>
            <span className="relative flex flex-col items-center leading-none">
              <span className="text-2xl font-bold tabular-nums">{percent}%</span>
              <span className="mt-1 text-xs text-muted-foreground">{t.dashboard.doneLabel}</span>
            </span>
          </div>
          <figcaption className="flex flex-col gap-1.5 text-sm sm:flex-row sm:gap-3">
            <span className="sr-only">{t.dashboard.doneVsOpen}</span>
            <Legend tone="bg-pal-green" label={t.dashboard.doneLabel} value={done} />
            <Legend tone="bg-caramel" label={t.dashboard.openLabel} value={open} />
          </figcaption>
        </figure>

        {/* Due this week */}
        <figure className="flex min-w-0 flex-col gap-1">
          <figcaption className="text-sm font-medium">{t.dashboard.dueThisWeek}</figcaption>
          {today === null ? (
            <ChartPlaceholder className="h-32 w-full" />
          ) : (
            <>
              <DueBars data={bars} onSelect={showDeadlines} />
              <ul className="sr-only">
                {bars.map((bar) => (
                  <li key={bar.label}>{bar.title}</li>
                ))}
              </ul>
            </>
          )}
        </figure>
      </div>

      {blocked && <BlockedStat cards={blocked.cards} total={blocked.total} />}
    </Panel>
  );
}

function Legend({ tone, label, value }: { tone: string; label: string; value: number }) {
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <span className={cn("size-2.5 shrink-0 rounded-full", tone)} aria-hidden="true" />
      {label}
      <span className="font-semibold text-foreground tabular-nums">{value}</span>
    </span>
  );
}

/** "3 blocked": one small number; clicking it shows which cards and why. */
function BlockedStat({ cards, total }: { cards: BlockedCard[]; total: number }) {
  const { t } = useI18n();
  if (total === 0) {
    return (
      <p className="flex items-center gap-2 border-t pt-4 text-sm text-muted-foreground">
        <AlertTriangle className="size-4" aria-hidden="true" />
        {t.dashboard.nothingBlocked}
      </p>
    );
  }
  const more = total - cards.length;
  return (
    <div className="border-t pt-4">
      <Popover.Root>
        <Popover.Trigger className="flex min-h-10 items-center gap-2 rounded-full bg-pal-red-soft px-3 text-sm font-medium text-pal-red-text transition-colors hover:bg-pal-red-soft/70 focus-visible:outline-2 focus-visible:outline-ring">
          <AlertTriangle className="size-4" aria-hidden="true" />
          {t.dashboard.blockedCount(total)}
          <ChevronDown className="size-4" aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={6} align="start" className="z-50 outline-none">
            <Popover.Popup className={cn(POPUP, "flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-1 p-2")}>
              <Popover.Title className="px-2 pt-1 text-sm font-semibold">{t.dashboard.blocked}</Popover.Title>
              <ul className="flex flex-col">
                {cards.map((card) => (
                  <li key={card.id}>
                    <Link
                      href={card.board ? `/boards/${card.board.id}?card=${card.id}` : `/inbox?card=${card.id}`}
                      className="flex min-h-12 flex-col gap-0.5 rounded-xl px-2 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    >
                      <span className="truncate text-sm font-medium">{card.title}</span>
                      <span className="line-clamp-2 text-xs break-words text-pal-red-text">{card.reason}</span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {card.board ? (
                          <span className="truncate">{card.board.name}</span>
                        ) : (
                          <>
                            <Inbox className="size-3" aria-hidden="true" /> {t.common.inbox}
                          </>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {more > 0 && <p className="px-2 pb-1 text-xs text-muted-foreground">{t.dashboard.andMoreBlocked(more)}</p>}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
