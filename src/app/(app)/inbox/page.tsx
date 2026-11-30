import { Inbox } from "lucide-react";

import { idSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listBoards } from "@/server/services/boards";
import { getCard, listInboxCards } from "@/server/services/cards";

import { CardPanel } from "../boards/[boardId]/card-panel";
import { CardTile, type TagInfo } from "../boards/[boardId]/card-tile";

import { MoveToBoard } from "./move-to-board";
import { QuickCapture } from "./quick-capture";

export const metadata = { title: "Inbox · Creator Board" };

/** Inbox cards cannot have tags (tags belong to a board), so tiles get an empty tag list. */
const NO_TAGS = new Map<string, TagInfo>();

/**
 * The inbox: a place for quick ideas that do not belong to a board yet.
 * Capture with one line, add details in the card panel (?card=<id>), and
 * move a card to a board when it is ready.
 */
export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  await requireUser();
  const { card: cardParam } = await searchParams;
  const db = await createSupabaseServerClient();
  const [cards, boards] = await Promise.all([listInboxCards(db), listBoards(db)]);
  const inbox = cards.ok ? cards.data : [];
  const boardOptions = boards.ok ? boards.data.map(({ id, name, color }) => ({ id, name, color })) : [];

  // ?card=<id> opens the panel, but only for a card that is in the inbox.
  const cardId = idSchema.safeParse(cardParam);
  const openCard = cardId.success ? await getCard(db, cardId.data) : null;
  const panelCard = openCard?.ok && openCard.data?.boardId === null ? openCard.data : null;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <header className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Inbox className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Inbox</h1>
          <p className="text-xs text-muted-foreground">
            Quick ideas that are not on a board yet · {inbox.length} {inbox.length === 1 ? "card" : "cards"}
          </p>
        </div>
      </header>

      <QuickCapture />

      {!cards.ok ? (
        <p className="text-sm text-destructive">The inbox could not be loaded. Try again.</p>
      ) : inbox.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-12 text-center text-muted-foreground">
          <Inbox className="size-6 opacity-60" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">Your inbox is empty</p>
          <p className="max-w-xs text-xs">Type an idea above and press Enter. Move it to a board when it is ready.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {inbox.map((card) => (
            <li key={card.id} className="flex flex-col gap-1">
              <CardTile card={card} tags={NO_TAGS} />
              <MoveToBoard cardId={card.id} title={card.title} boards={boardOptions} />
            </li>
          ))}
        </ul>
      )}

      {panelCard && (
        <CardPanel
          key={panelCard.id}
          card={panelCard}
          columns={[]}
          tags={[]}
          boards={boardOptions.map(({ id, name }) => ({ id, name }))}
        />
      )}
    </main>
  );
}
