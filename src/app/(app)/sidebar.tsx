"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { arrayMove } from "@dnd-kit/sortable";
import { Archive, ChevronsUpDown, History, Home, Inbox, LogOut, Menu, Plus, Settings, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";

import { BoardIcon } from "@/components/board-icon";
import { DragHandle, SortableArea, useSortableItem } from "@/components/sortable";
import { useToast } from "@/components/toast";
import { Logo as AppLogo } from "@/components/logo";
import { RunningTimerBar } from "@/components/timer";
import { Avatar } from "@/components/ui/avatar";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { asPaletteColor, ICON_TILE, NAV_ACTIVE } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";

import { logout } from "./actions";
import { reorderBoardAction } from "./boards/actions";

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
};

/**
 * The app's left-hand navigation. On wide screens it is always visible; on
 * phones it is hidden behind a menu button at the top.
 */
export function Sidebar({ boards, inboxCount, user }: SidebarProps) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav aria-label={t.nav.main} className="flex h-full flex-col gap-6 overflow-y-auto p-4">
      <Link
        href="/"
        className="flex items-center gap-3 rounded-lg px-1 pt-1 text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => setOpen(false)}
      >
        <Logo />
        kanbanOS
      </Link>

      <div className="flex flex-col gap-1">
        <NavLink href="/" active={pathname === "/"} onNavigate={() => setOpen(false)}>
          <Home className="size-5" aria-hidden="true" />
          {t.nav.dashboard}
        </NavLink>
        <NavLink href="/inbox" active={pathname === "/inbox"} onNavigate={() => setOpen(false)}>
          <Inbox className="size-5" aria-hidden="true" />
          <span className="flex-1">{t.nav.inbox}</span>
          {inboxCount > 0 && (
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {inboxCount}
            </span>
          )}
        </NavLink>
      </div>

      <div className="flex flex-col gap-1">
        <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{t.nav.boards}</p>
        {/* Your own boards can be reordered; boards shared with you follow, by name. */}
        <SortableBoards
          boards={boards.filter((board) => !board.shared)}
          pathname={pathname}
          onNavigate={() => setOpen(false)}
        />
        {boards.some((board) => board.shared) && (
          <ul className="flex flex-col gap-1" aria-label={t.nav.sharedWithYou}>
            {boards
              .filter((board) => board.shared)
              .map((board) => (
                <li key={board.id}>
                  <BoardNavLink
                    board={board}
                    active={pathname === `/boards/${board.id}`}
                    onNavigate={() => setOpen(false)}
                  />
                </li>
              ))}
          </ul>
        )}
        {boards.length === 0 && <p className="px-3 text-sm text-muted-foreground">{t.nav.noBoards}</p>}
        <NavLink href="/boards/new" active={pathname === "/boards/new"} onNavigate={() => setOpen(false)}>
          <Plus className="size-5 text-muted-foreground" aria-hidden="true" />
          <span className="text-muted-foreground">{t.nav.newBoard}</span>
        </NavLink>
      </div>

      <div className="mt-auto flex flex-col gap-1">
        <NavLink href="/activity" active={pathname === "/activity"} onNavigate={() => setOpen(false)}>
          <History className="size-5" aria-hidden="true" />
          {t.nav.activity}
        </NavLink>
        <NavLink href="/archive" active={pathname === "/archive"} onNavigate={() => setOpen(false)}>
          <Archive className="size-5" aria-hidden="true" />
          {t.nav.archive}
        </NavLink>
        <NavLink href="/settings" active={pathname.startsWith("/settings")} onNavigate={() => setOpen(false)}>
          <Settings className="size-5" aria-hidden="true" />
          {t.nav.settings}
        </NavLink>
        <div className="mt-3 flex flex-col gap-3 border-t pt-3">
          <RunningTimerBar onNavigate={() => setOpen(false)} />
          <UserMenu user={user} onNavigate={() => setOpen(false)} />
        </div>
      </div>
    </nav>
  );

  return (
    <>
      {/* Phones: top bar with a menu button */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b bg-sidebar px-3 py-2 md:hidden">
        <Link href="/" className="flex min-h-10 items-center gap-2 font-semibold">
          <Logo small />
          kanbanOS
        </Link>
        {/* Phones: the running timer stays in sight; the card name is in the menu. */}
        <div className="ml-auto mr-1">
          <RunningTimerBar compact />
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={open ? t.nav.closeMenu : t.nav.openMenu}
          aria-expanded={open}
          aria-controls="sidebar"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </Button>
      </div>

      <aside
        id="sidebar"
        className={cn(
          "w-72 shrink-0 border-r bg-sidebar md:w-64 xl:w-72",
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-lg max-md:transition-transform",
          open ? "max-md:translate-x-0" : "max-md:-translate-x-full",
          "md:sticky md:top-0 md:h-svh",
        )}
      >
        {nav}
      </aside>
      {open && (
        <button
          type="button"
          aria-label={t.nav.closeMenu}
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
    </>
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
      className={cn("group relative flex items-center", isDragging && "z-10 rounded-lg bg-card shadow-md")}
    >
      <div className="min-w-0 flex-1">
        <BoardNavLink board={board} active={active} onNavigate={onNavigate} />
      </div>
      <DragHandle
        label={t.nav.reorderBoard(board.name)}
        handleRef={handleRef}
        handleProps={handleProps}
        className="md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
      />
    </li>
  );
}

function NavLink({
  href,
  active,
  onNavigate,
  activeClassName,
  children,
}: {
  href: string;
  active: boolean;
  onNavigate: () => void;
  /** Background when active (defaults to neutral). */
  activeClassName?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5 text-[0.95rem] text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
        active && cn("font-medium text-foreground", activeClassName ?? "bg-sidebar-accent"),
      )}
    >
      {children}
    </Link>
  );
}

/** The app's mark (the kabanos logo), smaller in the phone top bar. */
function Logo({ small = false }: { small?: boolean }) {
  return <AppLogo className={small ? "size-7" : "size-9"} />;
}

const MENU_ITEM =
  "flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-sm outline-none data-highlighted:bg-muted";

/** The signed-in person (photo or letter, name, email); opens Settings and Log out. */
function UserMenu({ user, onNavigate }: { user: SidebarUser; onNavigate: () => void }) {
  const router = useRouter();
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  return (
    <MenuPrimitive.Root>
      <MenuPrimitive.Trigger
        className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-muted"
        aria-label={t.nav.accountMenu(user.name)}
      >
        <Avatar name={user.name} src={user.avatarUrl} decorative />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{user.name}</span>
          {user.email && <span className="truncate text-xs text-muted-foreground">{user.email}</span>}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Positioner side="top" sideOffset={6} align="start" className="z-50 outline-none">
          <MenuPrimitive.Popup className="w-60 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
            <MenuPrimitive.Item
              className={MENU_ITEM}
              onClick={() => {
                onNavigate();
                router.push("/settings");
              }}
            >
              <Settings className="size-4" aria-hidden="true" />
              {t.nav.settings}
            </MenuPrimitive.Item>
            <MenuPrimitive.Separator className="my-1 h-px bg-border" />
            <MenuPrimitive.Item
              className={MENU_ITEM}
              disabled={pending}
              onClick={() => startTransition(() => logout())}
            >
              <LogOut className="size-4" aria-hidden="true" />
              {t.nav.logOut}
            </MenuPrimitive.Item>
          </MenuPrimitive.Popup>
        </MenuPrimitive.Positioner>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

/** A board in the sidebar: its icon tile and name (a small mark when someone else owns it). */
function BoardNavLink({ board, active, onNavigate }: { board: SidebarBoard; active: boolean; onNavigate: () => void }) {
  const color = asPaletteColor(board.color);
  const { t } = useI18n();
  return (
    <NavLink
      href={`/boards/${board.id}`}
      active={active}
      onNavigate={onNavigate}
      activeClassName={color ? NAV_ACTIVE[color] : undefined}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg",
          color ? ICON_TILE[color] : "bg-muted",
        )}
      >
        <BoardIcon icon={board.icon} color={board.color} className="size-4 text-current" />
      </span>
      <span className="flex-1 truncate">{board.name}</span>
      {board.shared && <Users className="size-3.5 shrink-0 text-muted-foreground" aria-label={t.nav.sharedWithYou} />}
    </NavLink>
  );
}
