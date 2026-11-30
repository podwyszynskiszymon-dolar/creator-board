"use client";

import { Columns3, List } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { hrefWith } from "@/lib/url-params";
import { cn } from "@/lib/utils";

/**
 * "Board | List" switch. Built in the browser from the live address, because
 * filters change the address without asking the server; the links must keep them.
 */
export function ViewSwitch() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const view = searchParams.get("view") === "list" ? "list" : "board";
  const href = (target: "board" | "list") =>
    hrefWith(pathname, searchParams, { view: target === "list" ? "list" : null, card: null, new: null });

  const item = (active: boolean) =>
    cn(
      "flex h-10 items-center gap-1.5 rounded-md px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring md:h-8",
      active ? "bg-background font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
    );

  return (
    <nav aria-label="View" className="flex shrink-0 rounded-lg bg-muted p-0.5">
      <Link href={href("board")} aria-current={view === "board" ? "page" : undefined} className={item(view === "board")}>
        <Columns3 className="size-4" aria-hidden="true" />
        <span className="max-sm:sr-only">Board</span>
      </Link>
      <Link href={href("list")} aria-current={view === "list" ? "page" : undefined} className={item(view === "list")}>
        <List className="size-4" aria-hidden="true" />
        <span className="max-sm:sr-only">List</span>
      </Link>
    </nav>
  );
}
