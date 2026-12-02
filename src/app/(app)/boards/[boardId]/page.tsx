import { Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BoardIcon } from "@/components/board-icon";
import { PageHeader } from "@/components/ui/page-header";
import { asPaletteColor, ICON_TILE } from "@/lib/palette-styles";
import { parseBoardFilters, toSearchParams } from "@/lib/board-filters";
import { parseBoardView } from "@/lib/board-view";
import { idSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getBoard } from "@/server/services/boards";
import { shownName } from "@/lib/schemas/profile";
import { listActivity } from "@/server/services/activity";
import { getProfile } from "@/server/services/profile";
import { getCard, listBoardCards, searchBoardCardIds } from "@/server/services/cards";

import { BoardColumns } from "./board-columns";
import { BoardList } from "./board-list";
import { BoardTimeline } from "./board-timeline";
import { CardPanel } from "./card-panel";
import { NewCardPanel } from "./new-card-panel";
import { ViewSwitch } from "./view-switch";

/** How many of a card's latest changes its Activity tab shows. */
const CARD_ACTIVITY = 20;

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[boardId]">) {
  const user = await requireUser();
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

  // ?view=list / table / timeline; anything else is the Board.
  const view = parseBoardView(query.view);

  // ?card=<id> opens the details panel. Only cards of THIS board are shown;
  // anything else (bad id, archived, other board) simply shows no panel.
  const cardId = idSchema.safeParse(cardParam);
  // The card and its latest changes (the panel's Activity tab) load together.
  const [openCard, cardActivity] = cardId.success
    ? await Promise.all([
        getCard(db, cardId.data),
        listActivity(db, { beforeId: null, actor: "all", cardId: cardId.data, limit: CARD_ACTIVITY }),
      ])
    : [null, null];
  // Who may appear next to a comment (only needed with a panel open): for now only you.
  const profile = cardId.success ? await getProfile(db) : null;
  const people = {
    [user.id]: {
      name: shownName(profile?.ok ? profile.data.displayName : null, user.email),
      avatarUrl: profile?.ok ? profile.data.avatarUrl : null,
    },
  };
  const panelCard = openCard?.ok && openCard.data?.boardId === board.id ? openCard.data : null;
  // Previous / next in the panel follow the board: column by column, top to bottom.
  const order = cards.ok ? board.columns.flatMap((column) => cards.data.filter((c) => c.columnId === column.id).map((c) => c.id)) : [];
  const at = panelCard ? order.indexOf(panelCard.id) : -1;
  const neighbours = { previous: at > 0 ? (order[at - 1] ?? null) : null, next: at >= 0 ? (order[at + 1] ?? null) : null };

  // ?new=<columnId> opens the new-card panel, but only for a column of this board.
  const newColumnId = typeof newParam === "string" ? newParam : null;
  const newCardColumn = panelCard ? null : board.columns.find((column) => column.id === newColumnId);

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-5 p-4 md:p-8">
      <div className="flex flex-col gap-4">
        <PageHeader
          iconNode={<BoardIcon icon={board.icon} color={board.color} className="size-6 text-current" />}
          tile={boardColor ? ICON_TILE[boardColor] : "bg-muted"}
          title={board.name}
          subtitle={`${cardCount} ${cardCount === 1 ? "card" : "cards"} · ${board.columns.length} columns`}
          actions={
            <Link
              href={`/boards/${board.id}/settings`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border bg-card px-4 text-sm font-medium shadow-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Settings2 className="size-4" aria-hidden="true" />
              Board settings
            </Link>
          }
        />
        <ViewSwitch />
      </div>

      {view === "list" || view === "table" ? (
        <BoardList
          layout={view}
          columns={columnList}
          cards={cards.ok ? cards.data : []}
          tags={board.tags}
          textMatchIds={textMatchIds}
        />
      ) : view === "timeline" ? (
        <BoardTimeline columns={columnList} cards={cards.ok ? cards.data : []} tags={board.tags} textMatchIds={textMatchIds} />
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
          activity={cardActivity?.ok ? cardActivity.data.entries : []}
          viewerId={user.id}
          people={people}
          card={panelCard}
          columns={board.columns.map(({ id, name }) => ({ id, name }))}
          tags={board.tags}
          board={{ id: board.id, name: board.name, icon: board.icon, color: board.color, key: board.key }}
          neighbours={neighbours}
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
