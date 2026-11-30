import { Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BoardIcon } from "@/components/board-icon";
import { asPaletteColor, COLOR_BAND, ICON_TILE } from "@/lib/palette-styles";
import { parseBoardFilters, toSearchParams } from "@/lib/board-filters";
import { idSchema } from "@/lib/schemas/boards";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getBoard } from "@/server/services/boards";
import { getCard, listBoardCards, searchBoardCardIds } from "@/server/services/cards";

import { BoardColumns } from "./board-columns";
import { BoardList } from "./board-list";
import { CardPanel } from "./card-panel";
import { NewCardPanel } from "./new-card-panel";
import { ViewSwitch } from "./view-switch";

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[boardId]">) {
  await requireUser();
  const { boardId } = await params;
  const query = await searchParams;
  const { card: cardParam, new: newParam } = query;

  // A malformed id in the URL is simply "not found" (no database call needed).
  const id = idSchema.safeParse(boardId);
  if (!id.success) notFound();

  const db = await createSupabaseServerClient();
  const result = await getBoard(db, id.data);
  // Another user's board looks exactly like a missing one (row-level security).
  if (!result.ok || !result.data) notFound();
  const board = result.data;
  // Text search runs in the database (descriptions and checklists are not loaded for tiles);
  // the other filters run in the browser on the loaded cards.
  const { q } = parseBoardFilters(toSearchParams(query));
  const [cards, textMatches] = await Promise.all([
    listBoardCards(db, board.id),
    q ? searchBoardCardIds(db, board.id, q) : null,
  ]);
  // A failed search shows no matches rather than every card.
  const textMatchIds = textMatches ? (textMatches.ok ? textMatches.data : []) : null;
  const cardCount = cards.ok ? cards.data.length : 0;
  const boardColor = asPaletteColor(board.color);
  const columnList = board.columns.map(({ id, name, color }) => ({ id, name, color }));

  // ?view=list shows the List view; anything else is the Board.
  const view = query.view === "list" ? "list" : "board";

  // ?card=<id> opens the details panel. Only cards of THIS board are shown;
  // anything else (bad id, archived, other board) simply shows no panel.
  const cardId = idSchema.safeParse(cardParam);
  const openCard = cardId.success ? await getCard(db, cardId.data) : null;
  const panelCard = openCard?.ok && openCard.data?.boardId === board.id ? openCard.data : null;

  // ?new=<columnId> opens the new-card panel, but only for a column of this board.
  const newColumnId = typeof newParam === "string" ? newParam : null;
  const newCardColumn = panelCard ? null : board.columns.find((column) => column.id === newColumnId);

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl",
              boardColor ? ICON_TILE[boardColor] : "bg-muted",
            )}
          >
            <BoardIcon icon={board.icon} color={board.color} className="size-5 text-current" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight">{board.name}</h1>
            <p className="text-xs text-muted-foreground">
              {cardCount} {cardCount === 1 ? "card" : "cards"} · {board.columns.length} columns
            </p>
          </div>
          <ViewSwitch />
          <Link
            href={`/boards/${board.id}/settings`}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Settings2 className="size-4" aria-hidden="true" />
            <span className="max-sm:sr-only">Board settings</span>
          </Link>
        </div>
        <div
          aria-hidden="true"
          className={cn("h-1 rounded-full bg-gradient-to-r", boardColor ? COLOR_BAND[boardColor] : "from-border to-transparent")}
        />
      </header>

      {view === "list" ? (
        <BoardList columns={columnList} cards={cards.ok ? cards.data : []} tags={board.tags} textMatchIds={textMatchIds} />
      ) : (
        <BoardColumns
          boardId={board.id}
          columns={columnList}
          cards={cards.ok ? cards.data : []}
          tags={board.tags}
          textMatchIds={textMatchIds}
        />
      )}

      {panelCard && (
        <CardPanel
          key={panelCard.id}
          card={panelCard}
          columns={board.columns.map(({ id, name }) => ({ id, name }))}
          tags={board.tags}
        />
      )}

      {newCardColumn && (
        <NewCardPanel
          key={newCardColumn.id}
          boardId={board.id}
          columnId={newCardColumn.id}
          columns={board.columns.map(({ id, name }) => ({ id, name }))}
        />
      )}
    </main>
  );
}
