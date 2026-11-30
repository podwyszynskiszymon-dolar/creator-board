import { Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BoardIcon } from "@/components/board-icon";
import { idSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getBoard } from "@/server/services/boards";
import { getCard, listBoardCards } from "@/server/services/cards";

import { BoardColumns } from "./board-columns";
import { CardPanel } from "./card-panel";

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[boardId]">) {
  await requireUser();
  const { boardId } = await params;
  const { card: cardParam } = await searchParams;

  // A malformed id in the URL is simply "not found" (no database call needed).
  const id = idSchema.safeParse(boardId);
  if (!id.success) notFound();

  const db = await createSupabaseServerClient();
  const result = await getBoard(db, id.data);
  // Another user's board looks exactly like a missing one (row-level security).
  if (!result.ok || !result.data) notFound();
  const board = result.data;
  const cards = await listBoardCards(db, board.id);

  // ?card=<id> opens the details panel. Only cards of THIS board are shown;
  // anything else (bad id, archived, other board) simply shows no panel.
  const cardId = idSchema.safeParse(cardParam);
  const openCard = cardId.success ? await getCard(db, cardId.data) : null;
  const panelCard = openCard?.ok && openCard.data?.boardId === board.id ? openCard.data : null;

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <header className="flex items-center gap-2">
        <BoardIcon icon={board.icon} color={board.color} className="size-5" />
        <h1 className="text-xl font-semibold tracking-tight">{board.name}</h1>
        <Link
          href={`/boards/${board.id}/settings`}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Settings2 className="size-4" aria-hidden="true" />
          Board settings
        </Link>
      </header>

      <BoardColumns
        boardId={board.id}
        columns={board.columns.map(({ id, name, color }) => ({ id, name, color }))}
        cards={cards.ok ? cards.data : []}
        tags={board.tags}
      />

      {panelCard && (
        <CardPanel
          key={panelCard.id}
          card={panelCard}
          columns={board.columns.map(({ id, name }) => ({ id, name }))}
          tags={board.tags}
        />
      )}
    </main>
  );
}
