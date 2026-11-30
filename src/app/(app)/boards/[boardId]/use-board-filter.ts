"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { isFiltering, matchesFilters, parseBoardFilters } from "@/lib/board-filters";
import { useToday } from "@/lib/use-today";
import type { CardSummary } from "@/server/services/cards";

/**
 * The board's search and filters, read from the address, and which cards pass
 * them. Shared by the Board and the List view so both always show the same cards.
 */
export function useBoardFilter(cards: CardSummary[], textMatchIds: string[] | null) {
  const searchParams = useSearchParams();
  const filters = useMemo(() => parseBoardFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const today = useToday();
  const visibleIds = useMemo(() => {
    const textMatches = filters.q ? new Set(textMatchIds ?? []) : null;
    return new Set(cards.filter((card) => matchesFilters(card, filters, textMatches, today)).map((card) => card.id));
  }, [cards, filters, textMatchIds, today]);

  return { searchParams, filters, filtering: isFiltering(filters), visibleIds };
}
