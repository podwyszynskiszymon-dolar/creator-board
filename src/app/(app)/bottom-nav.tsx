"use client";

import { History, Home, Inbox, LayoutGrid, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { useI18n } from "@/i18n/client";
import { pushQueryOnClick } from "@/lib/url-params";
import { cn } from "@/lib/utils";

/**
 * Phones only (< 768 px): a bar across the bottom of the screen, where
 * thumbs reach, with a crimson "+" at its end. Wider screens use the rail.
 *
 * - Home, Inbox and Activity are links; the current one is lit.
 * - "Boards" opens the side drawer, which keeps the full board list.
 * - "+" adds a card: on a board it opens the new-card panel for the board's
 *   first column (?new=first); anywhere else it opens the Inbox with the
 *   capture field focused (?capture=1).
 */
export function BottomNav({
  pathname,
  inboxCount,
  boardsOpen,
  onToggleBoards,
}: {
  pathname: string;
  inboxCount: number;
  boardsOpen: boolean;
  onToggleBoards: () => void;
}) {
  const { t } = useI18n();
  const onBoard = /^\/boards\/[0-9a-f-]{36}$/.test(pathname);
  const addHref = onBoard ? `${pathname}?new=first` : "/inbox?capture=1";
  // Any board page (also its settings) counts as "Boards".
  const onBoardPage = pathname.startsWith("/boards/");

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-background px-3 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <nav aria-label={t.nav.quick} className="flex min-w-0 flex-1 items-center">
        <Item href="/" label={t.nav.dashboard} icon={Home} active={pathname === "/"} />
        <Item href="/inbox" label={t.nav.inbox} icon={Inbox} active={pathname === "/inbox"} badge={inboxCount > 0} />
        <button
          type="button"
          aria-expanded={boardsOpen}
          aria-controls="sidebar"
          onClick={onToggleBoards}
          className={cn(ITEM, onBoardPage && ACTIVE)}
        >
          <LayoutGrid className="size-5" aria-hidden="true" />
          <span className={LABEL}>{t.nav.boards}</span>
        </button>
        <Item href="/activity" label={t.nav.activity} icon={History} active={pathname === "/activity"} />
      </nav>
      <Link
        href={addHref}
        scroll={false}
        // On a board the new-card panel opens at once (only the address changes).
        onClick={onBoard ? (event) => pushQueryOnClick(event, { new: "first", card: null }) : undefined}
        aria-label={onBoard ? t.nav.addCard : t.nav.captureIdea}
        className="flex shrink-0 items-center justify-center rounded-xl bg-primary text-white transition-[scale] duration-150 ease-(--ease-out) focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-95 motion-reduce:transition-none size-11 focus-visible:outline-ring"
      >
        <Plus className="size-5" aria-hidden="true" />
      </Link>
    </div>
  );
}

const ITEM =
  "relative flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-item text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
const ACTIVE = "text-brand-text hover:text-brand-text";
const LABEL = "w-full truncate px-0.5 text-center text-[0.6875rem] leading-tight font-medium";

function Item({
  href,
  label,
  icon: Icon,
  active,
  badge = false,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  /** A small dot (the Inbox has cards waiting). */
  badge?: boolean;
}) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={cn(ITEM, active && ACTIVE)}>
      <Icon className="size-5" aria-hidden="true" />
      <span className={LABEL}>{label}</span>
      {badge && <span aria-hidden="true" className="absolute top-1.5 left-[calc(50%+0.625rem)] size-2 rounded-full bg-brand" />}
    </Link>
  );
}
