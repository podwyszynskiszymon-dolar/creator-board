"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { useOpeningCard } from "./board-context";
import { PanelShell } from "./card-panel";

/**
 * Makes opening a card feel instant. The card's details come from the server
 * (about half a second); without this, nothing would happen on screen until
 * then. When a tile is clicked we remember its id and title, and show the
 * panel at once with the title and grey placeholders. When the real panel
 * arrives (the address has ?card=<that id>), the placeholder steps aside and
 * the real panel takes its place without sliding in a second time.
 */

/** The placeholder panel, shown only while the clicked card is still loading. */
export function OpeningCardPanel() {
  const { opening, setOpening } = useOpeningCard();
  const shownCard = useSearchParams().get("card");
  const arrived = opening !== null && shownCard === opening.id;

  // Once the real panel is on screen, forget the click (after this render, so the real
  // panel can still see it and skip its slide-in).
  useEffect(() => {
    if (arrived) setOpening(null);
  }, [arrived, setOpening]);

  if (!opening || arrived) return null;
  return (
    <PanelShell wide title={opening.title} onClose={() => setOpening(null)} returnFocusTo={`[data-card-id="${opening.id}"] a`}>
      <div aria-busy="true" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">{opening.title}</h2>
          <div className="h-32 animate-pulse rounded-2xl bg-card shadow-panel motion-reduce:animate-none" />
          <div className="h-10 w-2/3 animate-pulse rounded-full bg-card shadow-panel motion-reduce:animate-none" />
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-card shadow-panel motion-reduce:animate-none" />
      </div>
    </PanelShell>
  );
}
