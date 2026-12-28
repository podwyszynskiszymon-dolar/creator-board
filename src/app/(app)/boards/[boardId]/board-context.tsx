"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext, useState, type MouseEvent, type ReactNode } from "react";

import type { CardSummary } from "@/server/services/cards";

/** A person on the board, as tiles and panels show them. */
export type BoardPerson = { id: string; name: string; avatarUrl: string | null };

type BoardContextValue = {
  /** People on the board by id (owner and members). */
  people: Record<string, BoardPerson>;
  /** True for viewers of a shared board: no adding, dragging or menus. */
  readOnly: boolean;
};

const BoardContext = createContext<BoardContextValue>({ people: {}, readOnly: false });

/**
 * Shares who is on the board and whether the signed-in person may change it
 * with every column and tile below, without passing props through each layer
 * (like a page-level variable in a low-code tool).
 */
export function BoardProvider({ value, children }: { value: BoardContextValue; children: ReactNode }) {
  return <BoardContext.Provider value={value}>{children}</BoardContext.Provider>;
}

export function useBoard(): BoardContextValue {
  return useContext(BoardContext);
}

/**
 * The card that was just clicked and is still loading (see opening-card.tsx), so its
 * panel can appear at once with what the board already knows about it. null when
 * nothing is loading.
 */
type Opening = { card: CardSummary } | null;

const OpeningContext = createContext<{ opening: Opening; setOpening: (value: Opening) => void }>({
  opening: null,
  setOpening: () => {},
});

export function OpeningCardProvider({ children }: { children: ReactNode }) {
  const [opening, setOpening] = useState<Opening>(null);
  return <OpeningContext value={{ opening, setOpening }}>{children}</OpeningContext>;
}

export function useOpeningCard() {
  return useContext(OpeningContext);
}

/**
 * For every link that opens a card (tiles, list and table rows, timeline chips):
 * call it in the link's onClick. The link still navigates as usual; this only
 * shows the card's panel at once while its details load. Clicks that open a new
 * tab or window (Ctrl / Cmd / Shift / Alt, other buttons) and the card that is
 * already open are left alone.
 */
export function useOpenCardFast() {
  const { setOpening } = useOpeningCard();
  const searchParams = useSearchParams();
  return (event: MouseEvent, card: CardSummary) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (searchParams.get("card") !== card.id) setOpening({ card });
  };
}
