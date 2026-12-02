import "server-only";

import { cookies, headers } from "next/headers";

import { DICTIONARIES, translateMessage, type Dictionary } from "./dictionaries";
import { LANGUAGE_COOKIE, pickLocale, type LanguageChoice, type Locale } from "./locales";

/**
 * The signed-in (or not) person's language for this request: their choice in
 * Settings (cookie), otherwise the browser's Accept-Language header.
 */
export async function getLocale(): Promise<Locale> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return pickLocale(cookieStore.get(LANGUAGE_COOKIE)?.value, headerStore.get("accept-language"));
}

/** The texts for this request, for Server Components, actions and route handlers. */
export async function getI18n(): Promise<{ locale: Locale; t: Dictionary; msg: (message: string) => string }> {
  const locale = await getLocale();
  return { locale, t: DICTIONARIES[locale], msg: (message) => translateMessage(message, locale) };
}

/** What Settings shows as chosen: "browser" when no choice was made. */
export async function getLanguageChoice(): Promise<LanguageChoice> {
  const value = (await cookies()).get(LANGUAGE_COOKIE)?.value;
  return value === "en" || value === "pl" ? value : "browser";
}
