import { LayoutGrid, Plus } from "lucide-react";
import Link from "next/link";

import { BoardIcon } from "@/components/board-icon";
import { asPaletteColor } from "@/lib/palette-styles";
import type { PaletteColor } from "@/lib/schemas/boards";
import type { Dictionary } from "@/i18n/dictionaries";
import { getI18n } from "@/i18n/server";
import { cn } from "@/lib/utils";
import type { BoardOverview } from "@/server/services/boards";

import { Panel } from "./panel";

/**
 * Every active board, with a thin bar split by column (coloured like the
 * columns) showing where its cards sit. The last column counts as "done".
 */
export async function BoardsPanel({ boards, className }: { boards: BoardOverview[]; className?: string }) {
  const { t } = await getI18n();
  return (
    <Panel
      title={t.dashboard.boards}
      icon={LayoutGrid}
      link={{ href: "/boards/new", label: t.dashboard.newBoard }}
      className={className}
    >
      {boards.length === 0 ? (
        // A new account starts empty (migration 28): one clear way in.
        <Link
          href="/boards/new"
          className="group flex flex-col items-center gap-3 rounded-2xl border border-dashed border-input px-4 py-8 text-center transition-colors duration-150 hover:border-ring hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none">
            <Plus className="size-5" aria-hidden="true" />
          </span>
          <span className="font-semibold">{t.dashboard.newBoard}</span>
          <span className="max-w-xs text-sm text-muted-foreground">{t.dashboard.firstBoardHint}</span>
        </Link>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {boards.map((board) => (
            <li key={board.id}>
              <BoardRow board={board} t={t} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function BoardRow({ board, t }: { board: BoardOverview; t: Dictionary }) {
  const total = board.columns.reduce((sum, column) => sum + column.cardCount, 0);
  const done = board.columns.at(-1)?.cardCount ?? 0;
  // Read out by screen readers instead of the coloured bar.
  const breakdown = board.columns.map((column) => `${column.name} ${column.cardCount}`).join(", ");

  return (
    <Link
      href={`/boards/${board.id}`}
      className="flex h-full flex-col gap-3 rounded-2xl bg-muted/70 p-4 transition-[background-color,translate] duration-200 ease-(--ease-out) hover:-translate-y-0.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring motion-reduce:hover:translate-y-0"
    >
      <span className="flex items-center gap-3">
        <BoardIcon icon={board.icon} color={board.color} className="size-5 shrink-0" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-semibold">{board.name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {t.plural.cards(total)}
            {total > 0 && ` · ${t.dashboard.done(done)}`}
          </span>
        </span>
      </span>
      <ColumnBar
        columns={board.columns}
        total={total}
        label={total === 0 ? t.dashboard.noCardsYet : t.dashboard.cardsPerColumn(breakdown)}
      />
    </Link>
  );
}

/** Tailwind needs whole class names in the code, so each palette colour is written out. */
const FILL: Record<PaletteColor, string> = {
  slate: "fill-pal-slate",
  red: "fill-pal-red",
  orange: "fill-pal-orange",
  amber: "fill-pal-amber",
  green: "fill-pal-green",
  teal: "fill-pal-teal",
  blue: "fill-pal-blue",
  indigo: "fill-pal-indigo",
  violet: "fill-pal-violet",
  pink: "fill-pal-pink",
};

/** Colours for columns that have none of their own, in column order (the last column is green). */
const DEFAULT_ORDER: PaletteColor[] = ["slate", "blue", "amber", "violet", "teal", "pink"];

/**
 * The bar is an SVG on purpose: segment widths are SVG numbers, not inline CSS.
 * The production Content-Security-Policy blocks style="" attributes in the HTML.
 */
function ColumnBar({ columns, total, label }: { columns: BoardOverview["columns"]; total: number; label: string }) {
  let x = 0;
  const last = columns.length - 1;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 100 8"
      preserveAspectRatio="none"
      className="h-2 w-full overflow-hidden rounded-full"
    >
      <rect width="100" height="8" className="fill-muted" />
      {total > 0 &&
        columns.map((column, index) => {
          if (column.cardCount === 0) return null;
          const width = (column.cardCount / total) * 100;
          const start = x;
          x += width;
          // A column's own colour; otherwise a default by position, the last ("done") column green.
          const color =
            asPaletteColor(column.color) ?? (index === last ? "green" : DEFAULT_ORDER[index % DEFAULT_ORDER.length]);
          return (
            <rect
              key={column.id}
              x={start}
              width={width}
              height="8"
              // A thin gap between segments, the same width however wide the bar is drawn.
              vectorEffect="non-scaling-stroke"
              strokeWidth={2}
              className={cn(color ? FILL[color] : "fill-muted-foreground/50", "stroke-card")}
            >
              <title>{`${column.name}: ${column.cardCount}`}</title>
            </rect>
          );
        })}
    </svg>
  );
}
