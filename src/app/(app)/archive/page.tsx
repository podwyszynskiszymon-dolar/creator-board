import { Archive, FileText, Inbox, LayoutGrid, Search, SquareStack } from "lucide-react";

import { BoardIcon } from "@/components/board-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { INTL_LOCALE, type Locale } from "@/i18n/locales";
import { getI18n } from "@/i18n/server";
import { LinkTabs } from "@/components/ui/link-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { listArchived, myArchived } from "@/server/services/archive";

import { ArchiveRow } from "./archive-row";
import { DeleteAllButton } from "./delete-all-button";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.archive} · kanbanOS` };
}

type Tab = "boards" | "cards";

/** ?q= is the search text: trimmed and capped, so a pasted essay cannot make a slow query. */
function parseQuery(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 100) : "";
}

function archiveHref(tab: Tab, q: string): string {
  const params = new URLSearchParams({ tab });
  if (q) params.set("q", q);
  return `/archive?${params.toString()}`;
}

/**
 * Archived boards and cards, on two tabs, with a search box. Restore brings
 * them back; Delete permanently removes them and their history for good
 * (only possible from here).
 */
export default async function ArchivePage({ searchParams }: PageProps<"/archive">) {
  const user = await requireUser();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const q = parseQuery(params.q);
  const db = await createSupabaseServerClient();
  // What Delete all would remove: only what this person owns, whatever the search shows.
  const [result, mine] = await Promise.all([listArchived(db, q), myArchived(db, user.id)]);
  const mineCount = mine.ok ? { boards: mine.data.boardIds.length, cards: mine.data.cardIds.length } : null;

  // With no tab chosen, open the one that has something in it (boards first).
  const tab: Tab =
    params.tab === "cards" || params.tab === "boards"
      ? params.tab
      : result.ok && result.data.boards.length === 0 && result.data.cards.length > 0
        ? "cards"
        : "boards";

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
      <PageHeader
        icon={Archive}
        title={t.archive.title}
        subtitle={t.archive.subtitle}
      />

      {!result.ok ? (
        <p className="text-sm text-destructive">{t.archive.loadFailed}</p>
      ) : (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <LinkTabs
              label={t.archive.title}
              className="md:min-w-64 md:flex-1"
              tabs={[
                {
                  href: archiveHref("boards", q),
                  label: t.archive.boards,
                  icon: LayoutGrid,
                  count: result.data.boards.length,
                  active: tab === "boards",
                },
                {
                  href: archiveHref("cards", q),
                  label: t.archive.cards,
                  icon: SquareStack,
                  count: result.data.cards.length,
                  active: tab === "cards",
                },
              ]}
            />
            {/* A plain GET form: works without JavaScript, and the search lives in the URL. */}
            <form role="search" action="/archive" className="relative md:w-56 lg:w-72">
              <input type="hidden" name="tab" value={tab} />
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                name="q"
                defaultValue={q}
                maxLength={100}
                placeholder={t.archive.search}
                aria-label={t.archive.searchLabel}
                className="h-10 w-full rounded-full bg-card dark:border pr-3 pl-9 text-sm shadow-panel outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </form>
            {mineCount && mineCount.boards + mineCount.cards > 0 && (
              <DeleteAllButton boards={mineCount.boards} cards={mineCount.cards} />
            )}
          </div>

          {tab === "boards" ? (
            <Section
              title={t.archive.archivedBoards}
              count={result.data.boards.length}
              empty={q ? t.archive.noBoardsMatch(q) : t.archive.noBoards}
            >
              {result.data.boards.map((board) => {
                return (
                  <ArchiveRow key={board.id} kind="board" id={board.id} name={board.name}>
                    <BoardIcon icon={board.icon} color={board.color} className="size-5 shrink-0" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate font-medium">{board.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {t.plural.cards(board.cardCount)} · {t.archive.archivedOn}{" "}
                        <ShortDate iso={board.archivedAt} locale={locale} />
                      </span>
                    </span>
                  </ArchiveRow>
                );
              })}
            </Section>
          ) : (
            <Section
              title={t.archive.archivedCards}
              count={result.data.cards.length}
              empty={q ? t.archive.noCardsMatch(q) : t.archive.noCards}
              footnote={t.archive.footnote}
            >
              {result.data.cards.map((card) => (
                <ArchiveRow
                  key={card.id}
                  kind="card"
                  id={card.id}
                  name={card.title}
                  openHref={card.board ? `/boards/${card.board.id}` : "/inbox"}
                  openLabel={card.board ? t.archive.openBoard : t.archive.openInbox}
                >
                  <Thumbnail url={card.coverUrl} />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <BoardChip board={card.board} inboxLabel={t.common.inbox} />
                      <span className="font-medium break-words">{card.title}</span>
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {t.archive.archived} <ShortDate iso={card.archivedAt} locale={locale} />
                      {card.columnName && (
                        <>
                          <span aria-hidden="true"> · </span>
                          {card.columnName}
                        </>
                      )}
                    </span>
                  </span>
                </ArchiveRow>
              ))}
            </Section>
          )}
        </>
      )}
    </main>
  );
}

function Section({
  title,
  count,
  empty,
  footnote,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  footnote?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="archive-section">
      <h2 id="archive-section" className="font-medium text-muted-foreground">
        {title} <span className="tabular-nums">({count})</span>
      </h2>
      {count === 0 ? (
        <EmptyState icon={Archive} title={empty} />
      ) : (
        <ul className="flex flex-col divide-y overflow-hidden rounded-2xl bg-card dark:border shadow-panel">{children}</ul>
      )}
      {footnote && <p className="text-xs text-muted-foreground">{footnote}</p>}
    </section>
  );
}

/** The card's cover photo, or a soft tile with a document icon. */
function Thumbnail({ url }: { url: string | null }) {
  return (
    <span className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted max-sm:hidden">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, see card-tile.tsx
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  );
}

/** A small pill with the board's icon and name (or "Inbox"). */
function BoardChip({
  board,
  inboxLabel,
}: {
  board: { name: string; color: string; icon: string } | null;
  inboxLabel: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-40 shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground",
      )}
    >
      {board ? (
        <BoardIcon icon={board.icon} color={board.color} className="size-3" />
      ) : (
        <Inbox className="size-3" aria-hidden="true" />
      )}
      <span className="truncate">{board?.name ?? inboxLabel}</span>
    </span>
  );
}

/** "28 Nov" (or "28 Nov 2025" for another year). UTC, so server and browser agree. */
function ShortDate({ iso, locale }: { iso: string; locale: Locale }) {
  const date = new Date(iso);
  const sameYear = date.getUTCFullYear() === new Date().getUTCFullYear();
  const text = date.toLocaleDateString(INTL_LOCALE[locale], {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  });
  return <time dateTime={iso}>{text}</time>;
}
