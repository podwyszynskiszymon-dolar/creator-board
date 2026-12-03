/**
 * Shared look for every dropdown menu, select and popover (Base UI), so they
 * all have the same shape and the same opening animation: a quick scale and
 * fade from the button that opened them (Base UI sets data-starting-style /
 * data-ending-style while it animates, and --transform-origin to that button).
 * Closing is a little faster than opening, so it feels responsive.
 */
export const POPUP =
  "origin-[var(--transform-origin)] rounded-2xl border bg-popover p-1.5 text-popover-foreground shadow-lift outline-none transition-[scale,opacity] duration-150 ease-(--ease-out) data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 data-ending-style:duration-100 motion-reduce:transition-none";
