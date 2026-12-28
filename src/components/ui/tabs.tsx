"use client";

import type { ComponentProps } from "react";
import { cn, Tabs } from "szym-ui";

/**
 * Tabs inside a page (szym-ui's Tabs) with our dark selected tab, which slides
 * to the one you pick. Use it as `import * as Tabs from "@/components/ui/tabs"`.
 * For tabs that are links to other pages, see link-tabs.tsx.
 */
export const { Root } = Tabs;

type WithClass<T> = Omit<T, "className"> & { className?: string };

export function List({ className, ...props }: WithClass<ComponentProps<typeof Tabs.List>>) {
  return (
    <Tabs.List
      // Arrow keys open the tab they land on.
      activateOnFocus
      {...props}
      className={cn(
        "w-max max-w-full overflow-x-auto bg-card font-normal shadow-panel [scrollbar-width:none] dark:border",
        // The sliding shape is added once the page is interactive; only then does the text on it turn light.
        "[&>[role=presentation]]:bg-ink has-[>[role=presentation]]:[&>[data-active]]:text-ink-foreground",
        className,
      )}
    />
  );
}

export function Trigger({ className, ...props }: WithClass<ComponentProps<typeof Tabs.Trigger>>) {
  return (
    <Tabs.Trigger
      {...props}
      className={cn(
        "group/tab h-10 flex-none px-3.5 text-muted-foreground data-active:font-medium data-active:text-foreground md:h-9",
        className,
      )}
    />
  );
}

/** A small number next to a tab's label. */
export function Count({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums group-data-active/tab:bg-ink-foreground/15 group-data-active/tab:text-inherit">
      {children}
    </span>
  );
}

export function Content({ className, ...props }: WithClass<ComponentProps<typeof Tabs.Content>>) {
  return <Tabs.Content {...props} className={cn("pt-0", className)} />;
}
