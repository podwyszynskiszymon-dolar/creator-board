import { MAX_TITLE } from "@/lib/schemas/cards";

/**
 * Title for a duplicated card: the original plus a suffix such as " (copy)".
 * Long titles are shortened first, so the suffix always fits in 200 characters.
 */
export function copyTitle(title: string, suffix: string): string {
  const base = title.trim().slice(0, MAX_TITLE - suffix.length).trimEnd();
  return `${base}${suffix}`;
}
