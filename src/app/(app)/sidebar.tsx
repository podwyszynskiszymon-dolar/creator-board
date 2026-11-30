"use client";

import { arrayMove } from "@dnd-kit/sortable";
import { Archive, History, Inbox, LogOut, Menu, Plus, Settings, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";

import { BoardIcon } from "@/components/board-icon";
import { DragHandle, SortableArea, useSortableItem } from "@/components/sortable";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { asPaletteColor, ICON_TILE, NAV_ACTIVE } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";

import { logout } from "./actions";
import { reorderBoardAction } from "./boards/actions";

export type SidebarBoard = { id: string; name: string; color: string; icon: string };

type SidebarProps = {
  boards: SidebarBoard[];
  inboxCount: number;
  email: string | null;
};

/**
 * The app's left-hand navigation. On wide screens it is always visible; on
 * phones it is hidden behind a menu button at the top.
 */
export function Sidebar({ boards, inboxCount, email }: SidebarProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav aria-label="Main" className="flex h-full flex-col gap-6 p-3">
      <Link href="/" className="px-2 pt-1 text-base font-semibold tracking-tight" onClick={() => setOpen(false)}>
        Creator Board
      </Link>

      <div className="flex flex-col gap-0.5">
        <NavLink href="/inbox" active={pathname === "/inbox"} onNavigate={() => setOpen(false)}>
          <Inbox className="size-4" aria-hidden="true" />
          <span className="flex-1">Inbox</span>
          {inboxCount > 0 && (
            <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground tabular-nums">{inboxCount}</span>
          )}
        </NavLink>
      </div>

      <div className="flex flex-col gap-0.5">
        <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Boards</p>
        <SortableBoards boards={boards} pathname={pathname} onNavigate={() => setOpen(false)} />
        {boards.length === 0 && <p className="px-2 text-sm text-muted-foreground">No boards yet.</p>}
        <NavLink href="/boards/new" active={pathname === "/boards/new"} onNavigate={() => setOpen(false)}>
          <Plus className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="text-muted-foreground">New board</span>
        </NavLink>
      </div>

      <div className="mt-auto flex flex-col gap-0.5">
        <NavLink href="/activity" active={pathname === "/activity"} onNavigate={() => setOpen(false)}>
          <History className="size-4" aria-hidden="true" />
          Activity
        </NavLink>
        <NavLink href="/archive" active={pathname === "/archive"} onNavigate={() => setOpen(false)}>
          <Archive className="size-4" aria-hidden="true" />
          Archive
        </NavLink>
        <NavLink
          href="/settings"
          active={pathname.startsWith("/settings")}
          onNavigate={() => setOpen(false)}
        >
          <Settings className="size-4" aria-hidden="true" />
          Settings
        </NavLink>
        <div className="mt-2 border-t pt-3">
          <p className="truncate px-2 pb-2 text-xs text-muted-foreground" title={email ?? undefined}>
            {email}
          </p>
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm" className="w-full justify-start gap-2">
              <LogOut className="size-4" aria-hidden="true" />
              Log out
            </Button>
          </form>
        </div>
      </div>
    </nav>
  );

  return (
    <>
      {/* Phones: top bar with a menu button */}
      <div className="flex items-center justify-between border-b bg-background px-3 py-2 md:hidden">
        <span className="font-semibold">Creator Board</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="sidebar"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </Button>
      </div>

      <aside
        id="sidebar"
        className={cn(
          "w-64 shrink-0 border-r bg-background",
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
          aria-label="Close menu"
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
  const [, startTransition] = useTransition();
  const toast = useToast();

  function reorder(id: string, toIndex: number) {
    const from = ordered.findIndex((b) => b.id === id);
    startTransition(async () => {
      setOrdered(arrayMove(ordered, from, toIndex));
      const result = await reorderBoardAction(id, toIndex);
      if (result.error) toast({ message: result.error, tone: "error" });
      else toast({ message: "Board moved.", tone: "default", undoTx: result.undoTx });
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
  const color = asPaletteColor(board.color);
  return (
    <li
      ref={ref}
      style={style}
      className={cn("group relative flex items-center", isDragging && "z-10 rounded-md bg-background shadow-md")}
    >
      <div className="min-w-0 flex-1">
        <NavLink
          href={`/boards/${board.id}`}
          active={active}
          onNavigate={onNavigate}
          activeClassName={color ? NAV_ACTIVE[color] : undefined}
        >
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-md",
              color ? ICON_TILE[color] : "bg-muted",
            )}
          >
            <BoardIcon icon={board.icon} color={board.color} className="size-3.5 text-current" />
          </span>
          <span className="truncate">{board.name}</span>
        </NavLink>
      </div>
      <DragHandle
        label={`Reorder board ${board.name}`}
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
        "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-muted hover:text-foreground",
        active && cn("font-medium text-foreground", activeClassName ?? "bg-muted"),
      )}
    >
      {children}
    </Link>
  );
}
