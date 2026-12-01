import { Archive, Inbox } from "lucide-react";
import type { ReactNode } from "react";

import { BoardIcon } from "@/components/board-icon";
import { asPaletteColor, ICON_TILE } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listArchived } from "@/server/services/archive";

import { ArchiveRow } from "./archive-row";

export const metadata = { title: "Archive · Creator Board" };

/**
 * Archived boards and cards. Restore brings them back; Delete permanently
 * removes them and their history for good (only possible from here).
 */
export default async function ArchivePage() {
  await requireUser();
  const db = await createSupabaseServerClient();
  const result = await listArchived(db);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <header className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Archive className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Archive</h1>
          <p className="text-xs text-muted-foreground">Archived boards and cards. Restore them, or delete them for good.</p>
        </div>
      </header>

      {!result.ok ? (
        <p className="text-sm text-destructive">The archive could not be loaded. Try again.</p>
      ) : (
        <>
          <Section title="Boards" count={result.data.boards.length} empty="No archived boards.">
            {result.data.boards.map((board) => {
              const color = asPaletteColor(board.color);
              return (
                <ArchiveRow key={board.id} kind="board" id={board.id} name={board.name}>
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      color ? ICON_TILE[color] : "bg-muted",
                    )}
                  >
                    <BoardIcon icon={board.icon} color={board.color} className="size-4 text-current" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">{board.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {board.cardCount} {board.cardCount === 1 ? "card" : "cards"} · archived <ShortDate iso={board.archivedAt} />
                    </span>
                  </span>
                </ArchiveRow>
              );
            })}
          </Section>

          <Section title="Cards" count={result.data.cards.length} empty="No archived cards.">
            {result.data.cards.map((card) => (
              <ArchiveRow key={card.id} kind="card" id={card.id} name={card.title}>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-medium break-words">{card.title}</span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    {card.boardName === null ? (
                      <>
                        <Inbox className="size-3" aria-hidden="true" /> Inbox
                      </>
                    ) : (
                      <span className="truncate">
                        {card.boardName}
                        {card.columnName && ` › ${card.columnName}`}
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">
                      archived <ShortDate iso={card.archivedAt} />
                    </span>
                  </span>
                </span>
              </ArchiveRow>
            ))}
          </Section>

          <p className="text-xs text-muted-foreground">
            Cards on an archived board are not listed separately; they come back when you restore the board.
          </p>
        </>
      )}
    </main>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2" aria-labelledby={`archive-${title}`}>
      <h2 id={`archive-${title}`} className="text-sm font-medium">
        {title} <span className="text-muted-foreground tabular-nums">({count})</span>
      </h2>
      {count === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border bg-card">{children}</ul>
      )}
    </section>
  );
}

/** "28 Nov" (or "28 Nov 2025" for another year). UTC, so server and browser agree. */
function ShortDate({ iso }: { iso: string }) {
  const date = new Date(iso);
  const sameYear = date.getUTCFullYear() === new Date().getUTCFullYear();
  const text = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  });
  return <time dateTime={iso}>{text}</time>;
}
