"use client";

import { createContext, useContext, type ReactNode } from "react";

import { DICTIONARIES, translateMessage, type Dictionary } from "./dictionaries";
import type { Locale } from "./locales";

const I18nContext = createContext<Locale>("en");

/**
 * Gives every browser component the language chosen on the server. Only the
 * locale name crosses from server to browser; the texts are imported here
 * (they include small functions for plurals, which cannot be sent as data).
 */
export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <I18nContext.Provider value={locale}>{children}</I18nContext.Provider>;
}

/**
 * The texts and locale in a Client Component: `const { t } = useI18n(); t.common.save`.
 * msg() translates a message that came back from the server in English.
 */
export function useI18n(): { locale: Locale; t: Dictionary; msg: (message: string) => string } {
  const locale = useContext(I18nContext);
  return { locale, t: DICTIONARIES[locale], msg: (message) => translateMessage(message, locale) };
}
