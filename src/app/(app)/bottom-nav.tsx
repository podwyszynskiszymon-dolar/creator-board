"use client";

import { History, Home, Inbox, LayoutGrid, Plus, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { ActivePill } from "@/components/ui/active-pill";
import { useI18n } from "@/i18n/client";
import { pushQueryOnClick } from "@/lib/url-params";
import { cn } from "@/lib/utils";

/**
 * Phones only (< 768 px): a floating pill bar at the bottom of the screen,
 * where thumbs reach, with a round ink "+" next to it (like the references
 * Szymon picked, 2026-12-03). Wider screens use the sidebar instead.
 *
 * - Home, Inbox and Activity are links; the current one is an ink pill.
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
  // Any board page (also its settings) counts as "Boards". Only one item is ever selected,
  // because the selected pill has one name (see ActivePill).
  const onBoardPage = pathname.startsWith("/boards/");

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-center justify-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
      <nav
        aria-label={t.nav.quick}
        className="pointer-events-auto flex items-center gap-1 rounded-full bg-card/95 p-1.5 shadow-lift dark:border"
      >
        <Item href="/" label={t.nav.dashboard} icon={Home} active={pathname === "/"} />
        <Item href="/inbox" label={t.nav.inbox} icon={Inbox} active={pathname === "/inbox"} badge={inboxCount > 0} />
        <button
          type="button"
          aria-label={t.nav.boards}
          aria-expanded={boardsOpen}
          aria-controls="sidebar"
          onClick={onToggleBoards}
          className={cn(ITEM, onBoardPage && ACTIVE)}
        >
          {onBoardPage && <ActivePill name="bottom-pill" />}
          <LayoutGrid className="size-5" aria-hidden="true" />
        </button>
        <Item href="/activity" label={t.nav.activity} icon={History} active={pathname === "/activity"} />
      </nav>
      <Link
        href={addHref}
        scroll={false}
        // On a board the new-card panel opens at once (only the address changes).
        onClick={onBoard ? (event) => pushQueryOnClick(event, { new: "first", card: null }) : undefined}
        aria-label={onBoard ? t.nav.addCard : t.nav.captureIdea}
        className="pointer-events-auto flex size-14 shrink-0 items-center justify-center rounded-full bg-ink text-ink-foreground shadow-lift transition-[scale] duration-150 ease-(--ease-out) active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
      >
        <Plus className="size-6" aria-hidden="true" />
      </Link>
    </div>
  );
}

const ITEM =
  "relative isolate flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const ACTIVE = "text-ink-foreground hover:text-ink-foreground";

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
  /** A small caramel dot (the Inbox has cards waiting). */
  badge?: boolean;
}) {
  return (
    <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} className={cn(ITEM, active && ACTIVE)}>
      {active && <ActivePill name="bottom-pill" />}
      <Icon className="size-5" aria-hidden="true" />
      {badge && <span aria-hidden="true" className="absolute top-2 right-2 size-2 rounded-full bg-caramel" />}
    </Link>
  );
}
