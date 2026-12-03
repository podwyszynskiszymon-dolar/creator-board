import { ViewTransition } from "react";

/**
 * A template (unlike a layout) is created fresh on every navigation to another
 * page. Wrapping the page in a <ViewTransition> with an "enter" animation makes
 * each new page fade and rise in gently (the "view" animation in globals.css)
 * instead of appearing all at once. Opening a card or changing filters stays on
 * the same page, so it does not replay.
 */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="view" default="none">
      {children}
    </ViewTransition>
  );
}
