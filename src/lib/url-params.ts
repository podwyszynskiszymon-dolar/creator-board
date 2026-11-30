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
