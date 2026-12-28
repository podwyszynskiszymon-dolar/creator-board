/**
 * Builds "path?query" from the current address with some keys changed
 * (null removes a key). Used so opening or closing a card keeps the board's
 * search and filters in the address.
 */
export function hrefWith(
  pathname: string,
  params: { toString(): string },
  changes: Record<string, string | null>,
): string {
  const next = new URLSearchParams(params.toString());
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) next.delete(key);
    else next.set(key, value);
  }
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** The parts of a click this module needs (a React or DOM mouse event fits). */
type ClickLike = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  preventDefault(): void;
};

/**
 * For a link that only opens a panel on the same page (?new=… for a new card):
 * changes the address with the browser's own history instead of asking the
 * server for the page again, so the panel opens at once. Next.js keeps
 * useSearchParams in step with history.pushState (see "Native History API" in
 * the Next.js docs), so the component that shows the panel reacts by itself.
 *
 * Clicks the browser should handle (new tab or window: Ctrl / Cmd / Shift /
 * Alt, or not the main button) are left alone, so the link still works there.
 */
export function pushQueryOnClick(event: ClickLike, changes: Record<string, string | null>): void {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.history.pushState(null, "", hrefWith(window.location.pathname, new URLSearchParams(window.location.search), changes));
}

/** Changes the address in place (no new history entry, no server request), e.g. closing a panel. */
export function replaceQuery(changes: Record<string, string | null>): void {
  window.history.replaceState(null, "", hrefWith(window.location.pathname, new URLSearchParams(window.location.search), changes));
}
