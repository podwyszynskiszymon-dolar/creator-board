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
      "-mb-px flex h-11 items-center gap-2 border-b-2 border-transparent px-3 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
      active && "border-primary font-medium text-primary",
    );

  return (
    <nav aria-label="View" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <div className="flex min-w-max gap-1 border-b">
        <Link href={href("board")} aria-current={view === "board" ? "page" : undefined} className={item(view === "board")}>
          <Columns3 className="size-4" aria-hidden="true" />
          Board
        </Link>
        <Link href={href("list")} aria-current={view === "list" ? "page" : undefined} className={item(view === "list")}>
          <List className="size-4" aria-hidden="true" />
          List
        </Link>
      </div>
    </nav>
  );
}
