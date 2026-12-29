"use client";

import { arrayMove } from "@dnd-kit/sortable";
import { Archive, History, Home, Inbox, LogOut, Plus, Settings, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { BoardTile } from "@/components/board-icon";
import { Logo } from "@/components/logo";
import { DragHandle, SortableArea, useSortableItem } from "@/components/sortable";
import { RunningTimerBar } from "@/components/timer";
import { useToast } from "@/components/toast";
import { ActivePill } from "@/components/ui/active-pill";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import * as Menu from "@/components/ui/menu";
import { VersionLabel } from "@/components/version-label";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

import { logout } from "./actions";
import { reorderBoardAction } from "./boards/actions";
import { BottomNav } from "./bottom-nav";

export type SidebarBoard = {
  id: string;
  name: string;
  color: string;
  icon: string;
  /** True when someone else owns the board and shared it with you. */
  shared?: boolean;
};

export type SidebarUser = {
  name: string;
  email: string | null;
  avatarUrl: string | null;
};

type SidebarProps = {
  boards: SidebarBoard[];
  inboxCount: number;
  user: SidebarUser;
  /** Version and build, read on the server (src/server/version.ts). */
  version: { version: string; build: string };
};

/**
 * The app's navigation: one slim, light column with the pages, the boards and the
 * account. On tablets it shows icons only; on phones it slides in from the bottom
 * bar's "Boards" (bottom-nav.tsx).
 */
export function Sidebar({ boards, inboxCount, user, version }: SidebarProps) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const shared = boards.filter((board) => board.shared);

  return (
    <>
      {/* Phones: a slim top bar (logo, and the running timer so it stays in sight). */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/95 px-4 py-1 md:hidden">
        <Link href="/" className="flex min-h-10 items-center gap-2 font-semibold">
          <Logo className="size-6" />
          kanbanOS
        </Link>
        <RunningTimerBar variant="compact" />
      </div>

      <aside
        id="sidebar"
        className={cn(
          "shrink-0 md:sticky md:top-0 md:z-40 md:h-svh",
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:transition-[translate,visibility] max-md:duration-(--duration-slow) max-md:ease-(--ease-out) motion-reduce:transition-none",
          // Closed on a phone it is also hidden, so Tab does not walk through links off screen.
          open ? "max-md:translate-x-0" : "max-md:invisible max-md:-translate-x-full",
        )}
      >
        <nav
          aria-label={t.nav.main}
          className="flex h-full w-68 flex-col gap-0.5 overflow-y-auto border-r bg-sidebar p-3 [scrollbar-width:none] md:max-lg:w-16 lg:w-56"
        >
          <Link
            href="/"
            onClick={close}
            className="mb-3 flex min-h-10 items-center gap-2.5 rounded-item px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring md:max-lg:justify-center md:max-lg:px-0"
          >
            <Logo className="size-7" />
            <span className={TEXT}>kanbanOS</span>
          </Link>

          <PageLink href="/" label={t.nav.dashboard} icon={Home} active={pathname === "/"} onNavigate={close} />
          <PageLink href="/inbox" label={t.nav.inbox} icon={Inbox} active={pathname === "/inbox"} onNavigate={close} count={inboxCount} />
          <PageLink href="/activity" label={t.nav.activity} icon={History} active={pathname === "/activity"} onNavigate={close} />
          <PageLink href="/archive" label={t.nav.archive} icon={Archive} active={pathname === "/archive"} onNavigate={close} />

          <div className="mt-5 flex items-center justify-between pl-2 md:max-lg:justify-center md:max-lg:border-t md:max-lg:pt-3 md:max-lg:pl-0">
            <p className={cn("text-sm font-bold tracking-[-0.01em]", TEXT)}>{t.nav.boards}</p>
            <Link
              href="/boards/new"
              aria-label={t.nav.newBoard}
              title={t.nav.newBoard}
              aria-current={pathname === "/boards/new" ? "page" : undefined}
              onClick={close}
              className={buttonClass({ variant: "ghost", size: "icon", className: "text-muted-foreground lg:size-7" })}
            >
              <Plus aria-hidden="true" />
            </Link>
          </div>
          {/* Your own boards can be reordered; boards shared with you follow, by name. */}
          <SortableBoards boards={boards.filter((board) => !board.shared)} pathname={pathname} onNavigate={close} />
          {shared.length > 0 && (
            <div className="mt-3 flex flex-col gap-0.5">
              <p className={cn("px-2 pb-1 text-xs font-medium text-muted-foreground", TEXT)}>{t.nav.sharedWithYou}</p>
              <ul className="flex flex-col gap-0.5" aria-label={t.nav.sharedWithYou}>
                {shared.map((board) => (
                  <li key={board.id}>
                    <BoardNavLink board={board} active={pathname === `/boards/${board.id}`} onNavigate={close} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {boards.length === 0 && <p className={cn("px-2 text-sm text-muted-foreground", TEXT)}>{t.nav.noBoards}</p>}

          <div className="mt-auto flex flex-col gap-0.5 pt-4">
            <div className="mb-2 md:max-lg:hidden">
              <RunningTimerBar onNavigate={close} />
            </div>
            <RunningTimerBar variant="rail" onNavigate={close} />
            <PageLink href="/settings" label={t.nav.settings} icon={Settings} active={pathname.startsWith("/settings")} onNavigate={close} />
            <UserMenu user={user} onNavigate={close} />
            <VersionLabel {...version} className="px-2 pt-2 md:max-lg:hidden" />
          </div>
        </nav>
      </aside>
      {open && (
        <button
          type="button"
          aria-label={t.nav.closeMenu}
          className="fixed inset-0 z-40 bg-(--overlay) md:hidden"
          onClick={close}
        />
      )}
      <BottomNav
        pathname={pathname}
        inboxCount={inboxCount}
        boardsOpen={open}
        onToggleBoards={() => setOpen((value) => !value)}
      />
    </>
  );
}

/** Words next to an icon: on tablets there is only room for the icon, screen readers still hear them. */
const TEXT = "md:max-lg:sr-only";
/** One line of the menu: a page or a board. */
const ROW =
  "relative isolate flex min-h-10 items-center gap-2.5 rounded-item px-2 text-sm text-foreground/80 transition-colors duration-150 hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring md:max-lg:justify-center md:max-lg:px-0 lg:min-h-9";
const ROW_ACTIVE = "font-semibold text-brand-text hover:bg-transparent hover:text-brand-text";

function PageLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
  count = 0,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  onNavigate: () => void;
  /** Cards waiting (Inbox); hidden when 0. */
  count?: number;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={label}
      className={cn(ROW, active && ROW_ACTIVE)}
    >
      {active && <ActivePill name="board-pill" />}
      <Icon className={cn("size-4.5 shrink-0", active ? "text-brand-text" : "text-muted-foreground")} aria-hidden="true" />
      <span className={cn("min-w-0 flex-1 truncate", TEXT)}>{label}</span>
      {count > 0 && (
        <span className="text-xs text-muted-foreground tabular-nums md:max-lg:absolute md:max-lg:top-1 md:max-lg:right-1">{count}</span>
      )}
    </Link>
  );
}

/**
 * The board list, reorderable by drag and drop. useOptimistic shows the new
 * order immediately; if the server refuses, React puts the old order back
 * when the transition ends, and a toast explains why.
 */
function SortableBoards({
  boards,
  pathname,
  onNavigate,
}: {
  boards: SidebarBoard[];
  pathname: string;
  onNavigate: () => void;
}) {
  const [ordered, setOrdered] = useOptimistic(boards);
  const { t } = useI18n();
  const [, startTransition] = useTransition();
  const toast = useToast();

  function reorder(id: string, toIndex: number) {
    const from = ordered.findIndex((b) => b.id === id);
    startTransition(async () => {
      setOrdered(arrayMove(ordered, from, toIndex));
      const result = await reorderBoardAction(id, toIndex);
      if (result.error) toast({ message: result.error, tone: "error" });
      else
        toast({
          message: t.nav.boardMoved,
          tone: "default",
          undoTx: result.undoTx,
        });
    });
  }

  return (
    <SortableArea
      id="sidebar-boards"
      ids={ordered.map((b) => b.id)}
      direction="vertical"
      itemLabel="board"
      nameOf={(id) => ordered.find((b) => b.id === id)?.name ?? "board"}
      onReorder={reorder}
    >
      <ul className="flex flex-col gap-0.5">
        {ordered.map((board) => (
          <SortableBoardItem
            key={board.id}
            board={board}
            active={pathname === `/boards/${board.id}`}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    </SortableArea>
  );
}

function SortableBoardItem({
  board,
  active,
  onNavigate,
}: {
  board: SidebarBoard;
  active: boolean;
  onNavigate: () => void;
}) {
  const { ref, style, isDragging, handleRef, handleProps } = useSortableItem(board.id);
  const { t } = useI18n();
  return (
    <li
      ref={ref}
      style={style}
      className={cn("group relative flex items-center", isDragging && "z-10 rounded-item bg-card shadow-lift")}
    >
      <div className="min-w-0 flex-1">
        <BoardNavLink board={board} active={active} onNavigate={onNavigate} />
      </div>
      <DragHandle
        label={t.nav.reorderBoard(board.name)}
        handleRef={handleRef}
        handleProps={handleProps}
        className={cn(
          "absolute right-0 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
          // Icons only on tablets: no room for the grip.
          "md:max-lg:hidden",
        )}
      />
    </li>
  );
}

/** The signed-in person (photo or letter) at the bottom of the menu; opens Settings and Log out. */
function UserMenu({ user, onNavigate }: { user: SidebarUser; onNavigate: () => void }) {
  const router = useRouter();
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  return (
    <Menu.Root>
      <Menu.Trigger
        className="flex min-h-11 w-full items-center gap-2.5 rounded-item px-1.5 text-left text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-sidebar-accent md:max-lg:justify-center md:max-lg:px-0"
        aria-label={t.nav.accountMenu(user.name)}
      >
        <Avatar name={user.name} src={user.avatarUrl} decorative className="size-7 text-xs ring-0" />
        <span className="min-w-0 flex-1 truncate md:max-lg:hidden">{user.name}</span>
      </Menu.Trigger>
      <Menu.Content side="right" align="end" className="w-60">
        <div className="flex flex-col px-3 py-2">
          <span className="truncate text-sm font-semibold">{user.name}</span>
          {user.email && <span className="truncate text-xs text-muted-foreground">{user.email}</span>}
        </div>
        <Menu.Separator />
        <Menu.Item
          onClick={() => {
            onNavigate();
            router.push("/settings");
          }}
        >
          <Settings className="size-4" aria-hidden="true" />
          {t.nav.settings}
        </Menu.Item>
        <Menu.Item disabled={pending} onClick={() => startTransition(() => logout())}>
          <LogOut className="size-4" aria-hidden="true" />
          {t.nav.logOut}
        </Menu.Item>
      </Menu.Content>
    </Menu.Root>
  );
}

/** A board in the menu: its icon on a tile in the board's colour, and its name. */
function BoardNavLink({ board, active, onNavigate }: { board: SidebarBoard; active: boolean; onNavigate: () => void }) {
  const { t } = useI18n();
  return (
    <Link
      href={`/boards/${board.id}`}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(ROW, active && ROW_ACTIVE)}
      title={board.name}
    >
      {active && <ActivePill name="board-pill" />}
      <BoardTile icon={board.icon} color={board.color} className="size-7 rounded-md" />
      <span className={cn("min-w-0 flex-1 truncate", TEXT)}>{board.name}</span>
      {board.shared && <Users className="size-3.5 shrink-0 text-muted-foreground md:max-lg:hidden" aria-label={t.nav.sharedWithYou} />}
    </Link>
  );
}
