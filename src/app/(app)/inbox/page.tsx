import { Inbox, ListChecks } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/ui/page-header";
import { idSchema } from "@/lib/schemas/boards";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listBoardOverview } from "@/server/services/boards";
import { shownName } from "@/lib/schemas/profile";
import { listActivity } from "@/server/services/activity";
import { getProfile } from "@/server/services/profile";
import { getCard, listInboxCards } from "@/server/services/cards";

import { CardPanel } from "../boards/[boardId]/card-panel";
import type { BoardTarget } from "./board-column-menu";
import { InboxList } from "./inbox-list";
import { ProcessMode } from "./process-mode";
import { QuickCapture } from "./quick-capture";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.inbox} · kanbanOS` };
}

/** How many of a card's latest changes its Activity tab shows. */
const CARD_ACTIVITY = 20;

/**
 * The inbox: quick ideas waiting for a board. Capture with one line, add
 * details in the card panel (?card=<id>), then sort them: one by one (move to a
 * board and column), several at once (select, then move or archive), or in
 * process mode (?process=1: one idea at a time, with keyboard shortcuts).
 */

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const user = await requireUser();
  const { t } = await getI18n();
  const { card: cardParam, capture, process } = await searchParams;
  const db = await createSupabaseServerClient();
  const [cards, overview] = await Promise.all([
    listInboxCards(db),
    listBoardOverview(db),
  ]);
  const inbox = cards.ok ? cards.data : [];
  // Only your own boards: a card's content is stored under the board's owner, so a card cannot
  // move from your inbox to a board someone else owns (moveCardToBoard refuses it too).
  const boardOptions: BoardTarget[] = overview.ok
    ? overview.data.boards
        .filter((board) => board.ownerId === user.id)
        .map(({ id, name, color, columns }) => ({
          id,
          name,
          color,
          columns: columns.map((c) => ({ id: c.id, name: c.name })),
        }))
    : [];
  const processing = process === "1" && cards.ok;

  // ?card=<id> opens the panel, but only for a card that is in the inbox.
  const cardId = idSchema.safeParse(cardParam);
  // The card and its latest changes (the panel's Activity tab) load together.
  const [openCard, cardActivity] = cardId.success
    ? await Promise.all([
        getCard(db, cardId.data),
        listActivity(db, {
          viewerId: user.id,
          beforeId: null,
          actor: "all",
          cardId: cardId.data,
          limit: CARD_ACTIVITY,
        }),
      ])
    : [null, null];
  // Who may appear next to a comment (only needed with a panel open): for now only you.
  const profile = cardId.success ? await getProfile(db) : null;
  const people = {
    [user.id]: {
      name: shownName(
        profile?.ok ? profile.data.displayName : null,
        user.email,
      ),
      avatarUrl: profile?.ok ? profile.data.avatarUrl : null,
    },
  };
  const panelCard =
    openCard?.ok && openCard.data?.boardId === null ? openCard.data : null;
  const at = panelCard ? inbox.findIndex((c) => c.id === panelCard.id) : -1;
  const neighbours = {
    previous: at > 0 ? (inbox[at - 1]?.id ?? null) : null,
    next: at >= 0 ? (inbox[at + 1]?.id ?? null) : null,
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
      <PageHeader
        icon={Inbox}
        title={t.inbox.title}
        subtitle={t.inbox.subtitle(t.plural.cards(inbox.length))}
        actions={
          inbox.length > 0 && !processing ? (
            <Link
              href="/inbox?process=1"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow-panel transition-[background-color,transform] duration-150 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.97] motion-reduce:transition-none"
            >
              <ListChecks className="size-4" aria-hidden="true" />
              {t.inbox.processInbox}
            </Link>
          ) : undefined
        }
      />

      {processing ? (
        <ProcessMode cards={inbox} boards={boardOptions} />
      ) : (
        <>
          {/* ?capture=1 (the phone bar's "+"): the field is ready to type in. */}
          <QuickCapture autoFocus={capture === "1"} />

          {!cards.ok ? (
            <p className="text-sm text-destructive">{t.inbox.loadFailed}</p>
          ) : inbox.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-12 text-center text-muted-foreground">
              <Inbox className="size-6 opacity-60" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">
                {t.inbox.empty}
              </p>
              <p className="max-w-xs text-xs">{t.inbox.emptyHint}</p>
            </div>
          ) : (
            <InboxList cards={inbox} boards={boardOptions} />
          )}
        </>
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
