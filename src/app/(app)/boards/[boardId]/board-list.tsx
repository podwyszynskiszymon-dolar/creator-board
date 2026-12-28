"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, CheckSquare, Columns3 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";

import { AppSelect } from "@/components/app-select";
import { DOT_COLOR } from "@/components/board-icon";
import { BlockedBadge, DueDateChip, EstimateChip, PriorityPill, TagChip } from "@/components/card-badges";
import {
  DEFAULT_SORT,
  nextSort,
  parseBoardSort,
  SORT_KEYS,
  sortCards,
  withSort,
  type BoardSort,
  type SortKey,
} from "@/lib/board-sort";
import { useI18n } from "@/i18n/client";
import { doneColumnId } from "@/lib/board-layout";
import { asPaletteColor, DONE_FADE, ROW_ACCENT } from "@/lib/palette-styles";
import { hrefWith } from "@/lib/url-params";
import { cn } from "@/lib/utils";
import type { CardSummary } from "@/server/services/cards";

import { useBoard, useOpenCardFast } from "./board-context";
import type { TagInfo } from "./card-tile";
import type { Column } from "./column-view";
import { FilterBar } from "./filter-bar";
import { useBoardFilter } from "./use-board-filter";

/**
 * Two views of the board's cards, with the same search and filters as the
 * Board view; click a card to open its panel.
 * - List (?view=list): compact rows grouped by column, in board order.
 * - Table (?view=table): sortable by clicking a header (kept in the address).
 *   Wide screens get a table, phones and tablets compact rows with a
 *   "Sort by" dropdown.
 */
export function BoardList({
  layout,
  columns,
  cards,
  tags,
  textMatchIds,
}: {
  layout: "list" | "table";
  columns: Column[];
  cards: CardSummary[];
  tags: TagInfo[];
  textMatchIds: string[] | null;
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const { searchParams, filters, filtering, visibleIds } = useBoardFilter(cards, textMatchIds);
  const { readOnly } = useBoard();
  const sort = useMemo(() => parseBoardSort(new URLSearchParams(searchParams.toString())), [searchParams]);
  const tagMap = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags]);
  const columnById = useMemo(() => new Map(columns.map((column) => [column.id, column])), [columns]);
  // Cards in the last column are done: their rows are shown faded.
  const doneId = doneColumnId(columns.map((column) => column.id));
  const fadeIfDone = (card: CardSummary) => card.columnId === doneId && DONE_FADE;

  const rows = useMemo(
    () =>
      sortCards(
        cards.filter((card) => visibleIds.has(card.id)),
        sort,
        columns.map((column) => column.id),
      ),
    [cards, visibleIds, sort, columns],
  );

  /** Sorting only reorders loaded cards, so the address changes in place (no request). */
  function setSort(next: BoardSort) {
    const query = withSort(new URLSearchParams(window.location.search), next).toString();
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  }

  const cardHref = (id: string) => hrefWith(pathname, searchParams, { card: id, new: null });
  // Shows the card's panel at once while its details load (opening-card.tsx).
  const openFast = useOpenCardFast();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <FilterBar filters={filters} tags={tags} matchCount={visibleIds.size} totalCount={cards.length} addCardColumnId={readOnly ? undefined : columns[0]?.id} />

      {/* Screen readers hear the new order; sighted users see the arrow in the header. */}
      <p className="sr-only" aria-live="polite">
        {sort.key === "board"
          ? t.board.sortedBoardOrder
          : t.board.sortedBy(t.board.sort[sort.key], sort.dir === "asc")}
      </p>

      {/* While filtering, the filter bar shows its own "no matches" box with Clear filters. */}
      {rows.length === 0 && filtering ? null : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          <p>{t.board.noCardsOnBoard}</p>
          <Link
            href={hrefWith(pathname, searchParams, { view: null, card: null, new: null })}
            className="flex h-10 items-center gap-1.5 rounded-full bg-card shadow-panel dark:border px-3 text-sm font-medium text-foreground hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring md:h-9"
          >
            <Columns3 className="size-4" aria-hidden="true" /> {t.board.goToBoard}
          </Link>
        </div>
      ) : layout === "list" ? (
        <div className="flex flex-col gap-5">
          {columns.map((column) => {
            const inColumn = cards.filter((card) => card.columnId === column.id && visibleIds.has(card.id));
            if (inColumn.length === 0) return null;
            const listColor = asPaletteColor(column.color);
            return (
              <section key={column.id} aria-labelledby={`list-${column.id}`} className="flex flex-col gap-2">
                <h3 id={`list-${column.id}`} className="flex items-center gap-2 text-sm font-semibold">
                  <ColumnName column={column} />
                  <span className="rounded-md bg-muted px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
                    {inColumn.length}
                  </span>
                </h3>
                <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card dark:border shadow-panel">
                  {inColumn.map((card) => (
                    <li key={card.id} data-card-id={card.id} className={cn(fadeIfDone(card))}>
                      <Link
                        href={cardHref(card.id)}
                        scroll={false}
                        onClick={(event) => openFast(event, card)}
                        className={cn(
                          "flex flex-col gap-1.5 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:flex-row md:items-center md:gap-4",
                          listColor && ROW_ACCENT[listColor],
                        )}
                      >
                        <span className="text-sm font-medium break-words md:flex-1">{card.title}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <Tags ids={card.tagIds} tags={tagMap} />
                          <PriorityPill priority={card.priority} />
                          {card.dueDate && <DueDateChip dueDate={card.dueDate} />}
                          {card.estimateMinutes !== null && <EstimateChip minutes={card.estimateMinutes} />}
                          {card.blocked && <BlockedBadge />}
                          <Checklist card={card} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          {/* Phones and tablets: compact rows + a sort dropdown. */}
          <div className="flex flex-col gap-3 lg:hidden">
            <SortPicker sort={sort} onChange={setSort} />
            <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card shadow-panel dark:border">
              {rows.map((card) => (
                <li key={card.id} data-card-id={card.id} className={cn(fadeIfDone(card))}>
                  <Link
                    href={cardHref(card.id)}
                    scroll={false}
                    onClick={(event) => openFast(event, card)}
                    className="flex flex-col gap-1.5 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span className="text-sm font-medium break-words">{card.title}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <ColumnName column={columnById.get(card.columnId ?? "")} />
                      <PriorityPill priority={card.priority} />
                      {card.dueDate && <DueDateChip dueDate={card.dueDate} />}
                      {card.estimateMinutes !== null && <EstimateChip minutes={card.estimateMinutes} />}
                      {card.blocked && <BlockedBadge />}
                      <Checklist card={card} />
                      <Tags ids={card.tagIds} tags={tagMap} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Wide screens: a table with sortable headers. */}
          <div className="hidden overflow-hidden rounded-2xl bg-card shadow-panel dark:border lg:block">
            <table className="w-full table-fixed text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <HeaderCell label={t.board.sort.title} sortKey="title" sort={sort} onSort={setSort} className="w-[27%]" />
                  <HeaderCell label={t.board.sort.column} sortKey="column" sort={sort} onSort={setSort} className="w-[13%]" />
                  <HeaderCell label={t.board.sort.priority} sortKey="priority" sort={sort} onSort={setSort} className="w-[10%]" />
                  <HeaderCell label={t.board.due} sortKey="due" sort={sort} onSort={setSort} className="w-[11%]" />
                  <HeaderCell label={t.board.sort.estimate} sortKey="estimate" sort={sort} onSort={setSort} className="w-[10%]" />
                  <th scope="col" className="w-[16%] px-3 py-2 font-medium">
                    {t.board.tags}
                  </th>
                  <HeaderCell label={t.board.sort.checklist} sortKey="checklist" sort={sort} onSort={setSort} className="w-[13%]" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((card) => (
                  // The title link is stretched over the whole row, so the row is one big click target.
                  <tr
                    key={card.id}
                    data-card-id={card.id}
                    className={cn("relative hover:bg-muted/50 has-focus-visible:bg-muted", fadeIfDone(card))}
                  >
                    <td className="px-3 py-2.5">
                      <Link
                        href={cardHref(card.id)}
                        scroll={false}
                        onClick={(event) => openFast(event, card)}
                        className="flex items-center gap-2 font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                      >
                        <span className="truncate">{card.title}</span>
                        {card.blocked && <BlockedBadge />}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <ColumnName column={columnById.get(card.columnId ?? "")} />
                    </td>
                    <td className="px-3 py-2.5">
                      {card.priority === "none" ? <Dash /> : <PriorityPill priority={card.priority} />}
                    </td>
                    <td className="px-3 py-2.5">{card.dueDate ? <DueDateChip dueDate={card.dueDate} /> : <Dash />}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {card.estimateMinutes !== null ? <EstimateChip minutes={card.estimateMinutes} /> : <Dash />}
                    </td>
                    <td className="px-3 py-2.5">
                      {card.tagIds.length > 0 ? (
                        <span className="flex flex-wrap gap-1">
                          <Tags ids={card.tagIds} tags={tagMap} />
                        </span>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {card.checklistTotal > 0 ? <Checklist card={card} /> : <Dash />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Dash() {
  const { t } = useI18n();
  return (
    <span className="text-muted-foreground/60" aria-label={t.common.noneShort}>
      —
    </span>
  );
}

function ColumnName({ column }: { column: Column | undefined }) {
  if (!column) return null;
  const color = asPaletteColor(column.color);
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", color ? DOT_COLOR[color] : "bg-muted-foreground/40")} />
      <span className="truncate">{column.name}</span>
    </span>
  );
}

function Checklist({ card }: { card: CardSummary }) {
  if (card.checklistTotal === 0) return null;
  const complete = card.checklistDone === card.checklistTotal;
  return (
    <span className={cn("inline-flex items-center gap-1 tabular-nums", complete && "text-pal-green-text")}>
      <CheckSquare className="size-3" aria-hidden="true" />
      <span className="sr-only">Checklist </span>
      {card.checklistDone}/{card.checklistTotal}
    </span>
  );
}

function Tags({ ids, tags }: { ids: string[]; tags: Map<string, TagInfo> }) {
  return ids.map((id) => {
    const tag = tags.get(id);
    return tag ? <TagChip key={id} name={tag.name} color={tag.color} /> : null;
  });
}

/** A column header that sorts: asc → desc → board order. aria-sort tells screen readers. */
function HeaderCell({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  sort: BoardSort;
  onSort: (next: BoardSort) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("p-1", className)}>
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, sortKey))}
        className={cn(
          "flex h-8 w-full items-center gap-1 rounded-md px-2 font-medium hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
          active && "text-foreground",
        )}
      >
        {label}
        <Icon className={cn("size-3.5", !active && "opacity-40")} aria-hidden="true" />
      </button>
    </th>
  );
}

/** Below 1024 px there are no table headers, so sorting is a dropdown plus a direction button. */
function SortPicker({ sort, onChange }: { sort: BoardSort; onChange: (next: BoardSort) => void }) {
  const { t } = useI18n();
  const keys = SORT_KEYS;
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">{t.board.sortBy}</span>
      <AppSelect
        ariaLabel={t.board.sortCardsBy}
        key={sort.key}
        defaultValue={sort.key}
        options={keys.map((key) => ({ value: key, label: t.board.sort[key] }))}
        onValueChange={(value) => {
          const key = keys.find((k) => k === value);
          if (key) onChange(key === "board" ? DEFAULT_SORT : { key, dir: sort.key === key ? sort.dir : "asc" });
        }}
        className="w-40"
      />
      {sort.key !== "board" && (
        <button
          type="button"
          onClick={() => onChange({ key: sort.key, dir: sort.dir === "asc" ? "desc" : "asc" })}
          aria-label={sort.dir === "asc" ? t.board.sortedAscending : t.board.sortedDescending}
          className="flex size-10 items-center justify-center rounded-full bg-card shadow-panel dark:border hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring"
        >
          {sort.dir === "asc" ? <ArrowUp className="size-4" aria-hidden="true" /> : <ArrowDown className="size-4" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}
