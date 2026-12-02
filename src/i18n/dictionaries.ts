import { en, type Dictionary } from "./en";
import type { Locale } from "./locales";
import { pl } from "./pl";

export type { Dictionary } from "./en";

export const DICTIONARIES: Record<Locale, Dictionary> = { en, pl };

/**
 * A message that came back from the server in English (a validation rule, a
 * database limit, an action error), in the given language. Unknown messages
 * stay as they are, so nothing is ever hidden.
 */
export function translateMessage(message: string, locale: Locale): string {
  return DICTIONARIES[locale].messages?.[message] ?? message;
}
