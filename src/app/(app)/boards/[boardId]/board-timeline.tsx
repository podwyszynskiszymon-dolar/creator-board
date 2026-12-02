"use client";

import { AlertTriangle, CalendarOff } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";

import { DOT_COLOR } from "@/components/board-icon";
import { PriorityPill } from "@/components/card-badges";
import { asPaletteColor } from "@/lib/palette-styles";
import { shortDate, timelineDays, weekdayName } from "@/lib/timeline";
import { hrefWith } from "@/lib/url-params";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";
import type { CardSummary } from "@/server/services/cards";

import type { TagInfo } from "./card-tile";
import type { Column } from "./column-view";
import { FilterBar } from "./filter-bar";
import { useBoardFilter } from "./use-board-filter";

/** Left border colour by priority, like the card tiles. */
const PRIORITY_EDGE = {
  none: "border-l-muted-foreground/30",
  low: "border-l-blue-500",
  medium: "border-l-amber-500",
  high: "border-l-red-500",
} as const;

/**
 * The Timeline view (?view=timeline): cards with a due date placed on their
 * day. Wide screens: weeks across the top, one row per column (scrolls
 * sideways). Phones and tablets: a list grouped by date. Cards without a due
 * date are listed at the end. Same search and filters as the other views.
 */
export function BoardTimeline({
  columns,
  cards,
  tags,
  textMatchIds,
}: {
  columns: Column[];
  cards: CardSummary[];
  tags: TagInfo[];
  textMatchIds: string[] | null;
}) {
  const pathname = usePathname();
  const today = useToday();
  const { searchParams, filters, visibleIds } = useBoardFilter(
    cards,
    textMatchIds,
  );
  const cardHref = (id: string) =>
    hrefWith(pathname, searchParams, { card: id, new: null });

  const visible = useMemo(
    () => cards.filter((card) => visibleIds.has(card.id)),
    [cards, visibleIds],
  );
  const dated = visible.filter(
    (card): card is CardSummary & { dueDate: string } => card.dueDate !== null,
  );
  const undated = visible.filter((card) => card.dueDate === null);

  // The viewer's "today" is only known in the browser; until then, nothing date-based is drawn.
  const days = useMemo(
    () =>
      today
        ? timelineDays(
            dated.map((card) => card.dueDate),
            today,
          )
        : [],
    [dated, today],
  );
  const firstDay = days[0];
  const lastDay = days.at(-1);
  const earlier = firstDay
    ? dated.filter((card) => card.dueDate < firstDay)
    : [];
  const later = lastDay ? dated.filter((card) => card.dueDate > lastDay) : [];
  const weeks = Array.from({ length: days.length / 7 }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  );

  // Phones: one group per date, in date order.
  const byDate = useMemo(() => {
    const groups = new Map<string, typeof dated>();
    for (const card of [...dated].sort((a, b) =>
      a.dueDate.localeCompare(b.dueDate),
    )) {
      const group = groups.get(card.dueDate) ?? [];
      group.push(card);
      groups.set(card.dueDate, group);
    }
    return [...groups.entries()];
  }, [dated]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <FilterBar
        filters={filters}
        tags={tags}
        matchCount={visibleIds.size}
        totalCount={cards.length}
        addCardColumnId={columns[0]?.id}
      />

      {today === null ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Checking dates…
        </p>
      ) : (
        <>
          {/* Wide screens: the grid. */}
          <div className="hidden overflow-x-auto rounded-2xl border bg-card shadow-panel lg:block">
            <table className="border-separate border-spacing-0 text-sm">
              <caption className="sr-only">
                Cards by due date, one row per column
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    rowSpan={2}
                    className="sticky left-0 z-10 w-40 min-w-40 border-r border-b bg-card px-4 text-left font-medium"
                  >
                    Column
                  </th>
                  {weeks.map((week) => (
                    <th
                      key={week[0]}
                      scope="colgroup"
                      colSpan={7}
                      className="border-b border-l px-3 py-2 text-left text-xs font-medium text-muted-foreground"
                    >
                      Week of {shortDate(week[0] ?? "")}
                    </th>
                  ))}
                </tr>
                <tr>
                  {days.map((day) => (
                    <th
                      key={day}
                      scope="col"
                      className={cn(
                        "w-28 min-w-28 border-b px-2 py-1.5 text-left text-xs font-normal text-muted-foreground",
                        weekdayName(day) === "Mon" && "border-l",
                        day === today &&
                          "bg-primary/10 font-semibold text-primary",
                      )}
                    >
                      <span className="block">{weekdayName(day)}</span>
                      <span className="block">{shortDate(day)}</span>
                      {day === today && (
                        <span className="sr-only"> (today)</span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {columns.map((column) => {
                  const color = asPaletteColor(column.color);
                  const inColumn = dated.filter(
                    (card) => card.columnId === column.id,
                  );
                  return (
                    <tr key={column.id}>
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-r border-b bg-card px-4 py-3 text-left align-top font-medium"
                      >
                        <span className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-2.5 shrink-0 rounded-full",
                              color
                                ? DOT_COLOR[color]
                                : "bg-muted-foreground/40",
                            )}
                          />
                          <span className="truncate">{column.name}</span>
                        </span>
                      </th>
                      {days.map((day) => {
                        const onDay = inColumn.filter(
                          (card) => card.dueDate === day,
                        );
                        return (
                          <td
                            key={day}
                            className={cn(
                              "border-b p-1 align-top",
                              weekdayName(day) === "Mon" && "border-l",
                              day === today && "bg-primary/5",
                            )}
                          >
                            <div className="flex flex-col gap-1">
                              {onDay.map((card) => (
                                <TimelineCard
                                  key={card.id}
                                  card={card}
                                  href={cardHref(card.id)}
                                  overdue={card.dueDate < today}
                                />
                              ))}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Phones and tablets: a list grouped by date. */}
          <div className="flex flex-col gap-4 lg:hidden">
            {byDate.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No cards with a due date.
              </p>
            )}
            {byDate.map(([day, group]) => (
              <section
                key={day}
                aria-labelledby={`due-${day}`}
                className="flex flex-col gap-2"
              >
                <h3
                  id={`due-${day}`}
                  className={cn(
                    "text-sm font-semibold",
                    day < today
                      ? "text-red-700 dark:text-red-300"
                      : day === today
                        ? "text-primary"
                        : "text-muted-foreground",
                  )}
                >
                  {weekdayName(day)} {shortDate(day)}
                  {day === today ? " · Today" : day < today ? " · Overdue" : ""}
                </h3>
                <div className="flex flex-col gap-1.5">
                  {group.map((card) => (
                    <TimelineCard
                      key={card.id}
                      card={card}
                      href={cardHref(card.id)}
                      overdue={card.dueDate < today}
                      columnName={
                        columns.find((column) => column.id === card.columnId)
                          ?.name
                      }
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>

          {(earlier.length > 0 || later.length > 0) && (
            <p className="hidden text-xs text-muted-foreground lg:block">
              {earlier.length > 0 &&
                `${earlier.length} older ${earlier.length === 1 ? "card is" : "cards are"} before this range. `}
              {later.length > 0 &&
                `${later.length} ${later.length === 1 ? "card is" : "cards are"} due after this range.`}{" "}
              Switch to the List view to see them.
            </p>
          )}

          {undated.length > 0 && (
            <section
              aria-labelledby="no-due-date"
              className="flex flex-col gap-2"
            >
              <h3
                id="no-due-date"
                className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"
              >
                <CalendarOff className="size-4" aria-hidden="true" /> No due
                date ({undated.length})
              </h3>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                {undated.map((card) => (
                  <TimelineCard
                    key={card.id}
                    card={card}
                    href={cardHref(card.id)}
                    overdue={false}
                    columnName={
                      columns.find((column) => column.id === card.columnId)
                        ?.name
                    }
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** A small card on the timeline: title, priority and (in lists) its column. Opens the card panel. */
function TimelineCard({
  card,
  href,
  overdue,
  columnName,
}: {
  card: CardSummary;
  href: string;
  overdue: boolean;
  columnName?: string | undefined;
}) {
  // The wrapper carries data-card-id, so the panel can give focus back to this link when it closes.
  return (
    <div data-card-id={card.id}>
      <Link
        href={href}
        scroll={false}
        title={card.title}
        className={cn(
          "flex min-h-10 flex-col justify-center gap-0.5 rounded-lg border border-l-4 bg-card px-2 py-1.5 text-xs shadow-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
          PRIORITY_EDGE[card.priority],
          overdue && "bg-red-500/[0.06]",
        )}
      >
        <span className="line-clamp-2 font-medium break-words">
          {card.title}
        </span>
        {(columnName || card.priority !== "none" || card.blocked) && (
          <span className="flex flex-wrap items-center gap-1 text-muted-foreground">
            {columnName && <span>{columnName}</span>}
            <PriorityPill priority={card.priority} />
            {card.blocked && (
              <AlertTriangle
                className="size-3 text-red-600 dark:text-red-400"
                aria-label="Blocked"
              />
            )}
          </span>
        )}
      </Link>
    </div>
  );
}
