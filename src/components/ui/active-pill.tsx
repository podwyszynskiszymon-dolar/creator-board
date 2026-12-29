import { ViewTransition } from "react";

import { cn } from "@/lib/utils";

/**
 * The coloured shape behind the selected item of a tab bar, view switch or menu.
 * Only the selected item draws it, and every pill of one bar shares a `name`,
 * so when the selection moves (a navigation) React's <ViewTransition> lets the
 * browser slide the pill from the old item to the new one instead of jumping.
 * Browsers without view transitions simply show it in the new place.
 *
 * The item itself needs `relative isolate` (so the pill sits behind its text).
 */
export function ActivePill({ name, className }: { name: string; className?: string }) {
  return (
    <ViewTransition name={name} share="pill" default="none">
      <span aria-hidden="true" className={cn("absolute inset-0 -z-10 rounded-item bg-brand-soft", className)} />
    </ViewTransition>
  );
}
