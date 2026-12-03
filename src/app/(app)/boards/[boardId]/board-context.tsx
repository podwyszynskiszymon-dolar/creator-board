"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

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
 * panel can appear at once. null when nothing is loading.
 */
type Opening = { id: string; title: string } | null;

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
