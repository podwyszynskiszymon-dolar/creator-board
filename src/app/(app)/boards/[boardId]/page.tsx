import { Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";

import { ExportMenu } from "@/components/export-menu";
import { buttonClass } from "@/components/ui/button";
import { parseBoardFilters, toSearchParams } from "@/lib/board-filters";
import { parseBoardView } from "@/lib/board-view";
import { shownColumnColor } from "@/lib/palette-styles";
import { idSchema } from "@/lib/schemas/boards";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { boardsToMoveTo, getBoard } from "@/server/services/boards";
import { listActivity } from "@/server/services/activity";
import { listInvites } from "@/server/services/invites";
import { getBoardPeople } from "@/server/services/members";
import { getCard, listBoardCards, searchBoardCardIds } from "@/server/services/cards";

import { BoardColumns } from "./board-columns";
import { BoardHeader } from "./board-header";
import { BoardProvider, OpeningCardProvider } from "./board-context";
import { BoardList } from "./board-list";
import { BoardTimeline } from "./board-timeline";
import { CardPanel } from "./card-panel";
import { MemberStack } from "./member-stack";
import { NewCardHost } from "./new-card-panel";
import { OpeningCardPanel } from "./opening-card";
import { ShareDialog } from "./share-dialog";

/** How many of a card's latest changes its Activity tab shows. */
const CARD_ACTIVITY = 20;

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[boardId]">) {
  const [{ boardId }, query, { t }, db] = await Promise.all([
    params,
    searchParams,
    getI18n(),
    createSupabaseServerClient(),
  ]);
  const { card: cardParam } = query;

  // A malformed id in the URL is simply "not found" (no database call needed).
  const id = idSchema.safeParse(boardId);
  if (!id.success) notFound();
  // ?card=<id> opens the details panel (checked again below: only cards of THIS board).
  const cardId = idSchema.safeParse(cardParam);
  // Text search runs in the database (descriptions and checklists are not loaded for tiles);
  // the other filters run in the browser on the loaded cards.
  const { q } = parseBoardFilters(toSearchParams(query));

  // Performance (redesign, 2026-12-03): the page used to wait for about 7 database trips one
  // after another. Now it makes two rounds, each in parallel:
  // 1. who is signed in + the board (row-level security already limits the board to its people;
  //    requireUser still redirects signed-out visitors before anything is shown);
  // 2. everything that needs the board: cards, search, people, invites, and the open card with
  //    its activity and the boards it could move to.
  const [user, result] = await Promise.all([requireUser(), getBoard(db, id.data)]);
  // Another user's board looks exactly like a missing one (row-level security).
  if (!result.ok || !result.data) notFound();
  const board = result.data;
  const isOwner = board.ownerId === user.id;

  const [cards, textMatches, team, invites, openCard, cardActivity, moveTargets] = await Promise.all([
    listBoardCards(db, board.id),
    q ? searchBoardCardIds(db, board.id, q) : null,
    getBoardPeople(db, { id: board.id, ownerId: board.ownerId }, { id: user.id, email: user.email }),
    // Pending invitations are only for the owner (the Share dialog).
    isOwner ? listInvites(db, board.id) : null,
    // The card and its latest changes (the panel's Activity tab).
    cardId.success ? getCard(db, cardId.data) : null,
    cardId.success
      ? listActivity(db, { viewerId: user.id, beforeId: null, actor: "all", cardId: cardId.data, limit: CARD_ACTIVITY })
      : null,
    // Boards the open card can switch to (same owner, and boards you can edit). Only shown to editors.
    cardId.success ? boardsToMoveTo(db, board.ownerId, user.id) : null,
  ]);
  // Everyone on the board, and what the signed-in person may do here.
  const boardPeople = team.ok ? team.data.people : [];
  const role = (team.ok ? team.data.viewerRole : null) ?? (isOwner ? "owner" : "viewer");
  const canEdit = role !== "viewer";
  const boardPeopleById = Object.fromEntries(
    boardPeople.map((person) => [person.id, { id: person.id, name: person.name, avatarUrl: person.avatarUrl }]),
  );
  // Names and photos by id (comments, assignees, tiles).
  const people: Record<string, { name: string; avatarUrl: string | null }> = Object.fromEntries(
    boardPeople.map((person) => [person.id, { name: person.name, avatarUrl: person.avatarUrl }]),
  );
  // A failed search shows no matches rather than every card.
  const textMatchIds = textMatches ? (textMatches.ok ? textMatches.data : []) : null;
  const cardCount = cards.ok ? cards.data.length : 0;
  const columnList = board.columns.map(({ id, name, color }) => ({
    id,
    name,
    color,
  }));
  // The same columns with the colour each is shown in (its own, or a default by position). Only the
  // Board view gets the plain list: its colour menu must know which columns have no colour.
  const shownColumns = columnList.map((column, index) => ({
    ...column,
    color: shownColumnColor(column.color, index, columnList.length),
  }));
  // What every card panel of this board needs (the open one and the instant one while loading).
  const panelProps = {
    viewerId: user.id,
    people,
    columns: shownColumns,
    tags: board.tags,
    board: { id: board.id, name: board.name, icon: board.icon, color: board.color, key: board.key },
    assignable: boardPeople.map(({ id, name, avatarUrl }) => ({ id, name, avatarUrl })),
    readOnly: !canEdit,
  };

  // ?view=list / table / timeline; anything else is the Board.
  const view = parseBoardView(query.view);

  // Only cards of THIS board are shown; anything else (bad id, archived, other board) simply
  // shows no panel.
  const panelCard = openCard?.ok && openCard.data?.boardId === board.id ? openCard.data : null;
  // Previous / next in the panel follow the board: column by column, top to bottom.
  const order = cards.ok
    ? board.columns.flatMap((column) => cards.data.filter((c) => c.columnId === column.id).map((c) => c.id))
    : [];
  const at = panelCard ? order.indexOf(panelCard.id) : -1;
  const neighbours = {
    previous: at > 0 ? (order[at - 1] ?? null) : null,
    next: at >= 0 ? (order[at + 1] ?? null) : null,
  };


  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <OpeningCardProvider>
        <BoardHeader
          name={board.name}
          icon={board.icon}
          color={board.color}
          subtitle={`${t.plural.cards(cardCount)} · ${t.plural.columns(board.columns.length)}${role === "owner" ? "" : ` · ${role === "editor" ? t.board.sharedCanEdit : t.board.sharedViewOnly}`}`}
          actions={
            <>
              {boardPeople.length > 1 && <MemberStack people={boardPeople} />}
              <ExportMenu href={`/boards/${board.id}/export`} />
              <ShareDialog
                boardId={board.id}
                boardName={board.name}
                people={boardPeople}
                invites={invites?.ok ? invites.data : []}
                viewerId={user.id}
                viewerRole={role}
              />
              {role === "owner" && (
                <Link
                  href={`/boards/${board.id}/settings`}
                  className={buttonClass({ variant: "ghost", className: "hover:bg-foreground/6 max-lg:px-3" })}
                >
                  <Settings2 className="size-4" aria-hidden="true" />
                  {/* Phones and tablets: icon only, so the header actions stay on one line. */}
                  <span className="max-lg:sr-only">{t.board.settings}</span>
                </Link>
              )}
            </>
          }
        />

      <div className="flex min-h-0 flex-1 flex-col p-4 md:px-8 md:py-5">
      <BoardProvider value={{ people: boardPeopleById, readOnly: !canEdit }}>
        {/* Switching Board / List / Table / Timeline crossfades (the key changes with the view). */}
        <ViewTransition key={view} name="board-view" share="view" enter="view" default="none">
          {view === "list" || view === "table" ? (
            <BoardList
              layout={view}
              columns={shownColumns}
              cards={cards.ok ? cards.data : []}
              tags={board.tags}
              textMatchIds={textMatchIds}
            />
          ) : view === "timeline" ? (
            <BoardTimeline
              columns={shownColumns}
              cards={cards.ok ? cards.data : []}
              tags={board.tags}
              textMatchIds={textMatchIds}
            />
          ) : (
            <BoardColumns
              boardId={board.id}
              columns={columnList}
              cards={cards.ok ? cards.data : []}
              tags={board.tags}
              textMatchIds={textMatchIds}
            />
          )}
        </ViewTransition>
      </BoardProvider>
      </div>

      {/* Shown the moment a card is clicked, until its details arrive. */}
      <OpeningCardPanel panel={panelProps} boardId={board.id} />

      {panelCard && (
        <CardPanel
          {...panelProps}
          key={panelCard.id}
          activity={cardActivity?.ok ? cardActivity.data.entries : []}
          card={panelCard}
          boards={canEdit && moveTargets?.ok ? moveTargets.data : []}
          neighbours={neighbours}
        />
      )}

      {/* ?new=<columnId>: opened in the browser at once (new-card-panel.tsx). */}
      <NewCardHost boardId={board.id} columns={board.columns.map(({ id, name }) => ({ id, name }))} canEdit={canEdit} />
      </OpeningCardProvider>
    </main>
  );
}
