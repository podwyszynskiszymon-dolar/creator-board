import { Inbox } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import { idSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listBoards } from "@/server/services/boards";
import { shownName } from "@/lib/schemas/profile";
import { listActivity } from "@/server/services/activity";
import { getProfile } from "@/server/services/profile";
import { getCard, listInboxCards } from "@/server/services/cards";

import { CardPanel } from "../boards/[boardId]/card-panel";
import { CardTile, type TagInfo } from "../boards/[boardId]/card-tile";

import { MoveToBoard } from "./move-to-board";
import { QuickCapture } from "./quick-capture";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.inbox} · kanbanOS` };
}

/** Inbox cards cannot have tags (tags belong to a board), so tiles get an empty tag list. */
const NO_TAGS = new Map<string, TagInfo>();

/**
 * The inbox: a place for quick ideas that do not belong to a board yet.
 * Capture with one line, add details in the card panel (?card=<id>), and
 * move a card to a board when it is ready.
 */
/** How many of a card's latest changes its Activity tab shows. */
const CARD_ACTIVITY = 20;

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const user = await requireUser();
  const { t } = await getI18n();
  const { card: cardParam, capture } = await searchParams;
  const db = await createSupabaseServerClient();
  const [cards, boards] = await Promise.all([listInboxCards(db), listBoards(db, user.id)]);
  const inbox = cards.ok ? cards.data : [];
  // Only your own boards: a card cannot move from your inbox to a board someone else owns.
  const boardOptions = boards.ok
    ? boards.data.filter((board) => board.ownerId === user.id).map(({ id, name, color }) => ({ id, name, color }))
    : [];

  // ?card=<id> opens the panel, but only for a card that is in the inbox.
  const cardId = idSchema.safeParse(cardParam);
  // The card and its latest changes (the panel's Activity tab) load together.
  const [openCard, cardActivity] = cardId.success
    ? await Promise.all([
        getCard(db, cardId.data),
        listActivity(db, { beforeId: null, actor: "all", cardId: cardId.data, limit: CARD_ACTIVITY }),
      ])
    : [null, null];
  // Who may appear next to a comment (only needed with a panel open): for now only you.
  const profile = cardId.success ? await getProfile(db) : null;
  const people = {
    [user.id]: {
      name: shownName(profile?.ok ? profile.data.displayName : null, user.email),
      avatarUrl: profile?.ok ? profile.data.avatarUrl : null,
    },
  };
  const panelCard = openCard?.ok && openCard.data?.boardId === null ? openCard.data : null;
  const at = panelCard ? inbox.findIndex((c) => c.id === panelCard.id) : -1;
  const neighbours = { previous: at > 0 ? (inbox[at - 1]?.id ?? null) : null, next: at >= 0 ? (inbox[at + 1]?.id ?? null) : null };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
      <PageHeader
        icon={Inbox}
        title={t.inbox.title}
        subtitle={t.inbox.subtitle(t.plural.cards(inbox.length))}
      />

      {/* ?capture=1 (the phone bar's "+"): the field is ready to type in. */}
      <QuickCapture autoFocus={capture === "1"} />

      {!cards.ok ? (
        <p className="text-sm text-destructive">{t.inbox.loadFailed}</p>
      ) : inbox.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-12 text-center text-muted-foreground">
          <Inbox className="size-6 opacity-60" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">{t.inbox.empty}</p>
          <p className="max-w-xs text-xs">{t.inbox.emptyHint}</p>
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
          activity={cardActivity?.ok ? cardActivity.data.entries : []}
          viewerId={user.id}
          people={people}
          card={panelCard}
          columns={[]}
          tags={[]}
          boards={boardOptions.map(({ id, name }) => ({ id, name }))}
          neighbours={neighbours}
        />
      )}
    </main>
  );
}
