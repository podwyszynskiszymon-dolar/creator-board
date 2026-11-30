import { LayoutGrid, Plus } from "lucide-react";
import Link from "next/link";

import { BoardIcon } from "@/components/board-icon";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { asPaletteColor, ICON_TILE, TILE_WASH } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listBoards } from "@/server/services/boards";

export default async function Home({ searchParams }: PageProps<"/">) {
  await requireUser();
  const { password } = await searchParams;
  const db = await createSupabaseServerClient();
  const [boards, cards] = await Promise.all([
    listBoards(db),
    // Only the board id of each active card: enough to count, nothing else is sent.
    db.from("cards").select("board_id").is("archived_at", null).not("board_id", "is", null),
  ]);

  const counts = new Map<string, number>();
  for (const card of cards.data ?? []) {
    if (card.board_id) counts.set(card.board_id, (counts.get(card.board_id) ?? 0) + 1);
  }

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 md:p-8">
      {password === "changed" && (
        <Alert role="status" className="max-w-md">
          <AlertDescription>Your new password is saved.</AlertDescription>
        </Alert>
      )}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your boards</h1>
        <p className="text-sm text-muted-foreground">Pick a board to continue where you left off.</p>
      </div>

      {!boards.ok ? (
        <Alert variant="destructive">
          <AlertDescription>{boards.error}</AlertDescription>
        </Alert>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.data.map((board) => {
            const color = asPaletteColor(board.color);
            const count = counts.get(board.id) ?? 0;
            return (
              <li key={board.id}>
                <Link
                  href={`/boards/${board.id}`}
                  className={cn(
                    "flex h-full items-center gap-4 rounded-2xl border bg-card bg-gradient-to-br to-transparent p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                    color ? TILE_WASH[color] : "from-muted",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-12 shrink-0 items-center justify-center rounded-xl",
                      color ? ICON_TILE[color] : "bg-muted",
                    )}
                  >
                    <BoardIcon icon={board.icon} color={board.color} className="size-6 text-current" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{board.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {count} {count === 1 ? "card" : "cards"}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          <li>
            <Link
              href="/boards/new"
              className="flex h-full min-h-22 items-center justify-center gap-2 rounded-2xl border border-dashed p-5 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {boards.data.length === 0 ? (
                <LayoutGrid className="size-5" aria-hidden="true" />
              ) : (
                <Plus className="size-5" aria-hidden="true" />
              )}
              New board
            </Link>
          </li>
        </ul>
      )}
    </main>
  );
}
