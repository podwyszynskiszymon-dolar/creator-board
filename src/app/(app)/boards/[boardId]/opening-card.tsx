"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, type ComponentProps } from "react";

import type { CardDetail, CardSummary } from "@/server/services/cards";

import { useOpeningCard } from "./board-context";
import { CardPanel } from "./card-panel";

/**
 * Makes opening a card feel instant. The card's details come from the server
 * (about half a second). When a card is clicked (tile, list or table row,
 * timeline chip: useOpenCardFast), the real card panel opens at once in its
 * `loading` mode, filled with what the board already knows about the card:
 * title, column, priority, due date, estimate, tags and people. Description,
 * checklist, comments and the rest show grey placeholders, and nothing can be
 * changed yet. When the details arrive (the address has ?card=<that id>), the
 * finished panel takes over in the same spot without sliding in again.
 */

/** What the panel needs that is the same for every card of the board (given by the page). */
type BoardPanelProps = Omit<ComponentProps<typeof CardPanel>, "card" | "loading" | "activity" | "neighbours" | "boards">;

export function OpeningCardPanel({ panel, boardId }: { panel: BoardPanelProps; boardId: string }) {
  const { opening, setOpening } = useOpeningCard();
  const shownCard = useSearchParams().get("card");
  const arrived = opening !== null && shownCard === opening.card.id;

  // Once the real panel is on screen, forget the click (after this render, so the real
  // panel can still see it and skip its slide-in).
  useEffect(() => {
    if (arrived) setOpening(null);
  }, [arrived, setOpening]);

  if (!opening || arrived) return null;
  return <CardPanel {...panel} key={opening.card.id} card={draftDetail(opening.card, boardId)} loading />;
}

/**
 * A card's details as far as the board knows them. The parts the board does not
 * have (description, checklist, comments, dates, time) stay empty: the panel
 * shows placeholders for them while loading, never these empty values.
 */
function draftDetail(card: CardSummary, boardId: string): CardDetail {
  return {
    id: card.id,
    boardId,
    columnId: card.columnId,
    title: card.title,
    description: "",
    priority: card.priority,
    dueDate: card.dueDate,
    estimateMinutes: card.estimateMinutes,
    blockedReason: null,
    tagIds: card.tagIds,
    checklist: [],
    links: [],
    photos: [],
    files: [],
    comments: [],
    assigneeIds: card.assigneeIds,
    number: null,
    timeEntries: [],
    createdAt: "",
    updatedAt: "",
  };
}
