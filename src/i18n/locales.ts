/**
 * Languages of the app. English is the default; Polish is used when the
 * browser asks for it first, or when the person picks it in Settings.
 * Pure functions, unit-tested in tests/unit/i18n.test.ts.
 */

export const LOCALES = ["en", "pl"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Settings -> Appearance -> Language. Missing cookie = follow the browser. */
export const LANGUAGE_COOKIE = "cb_lang";
export const LANGUAGE_CHOICES = ["browser", "en", "pl"] as const;
export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number];

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "pl";
}

/**
 * The browser's preference from its Accept-Language header, e.g.
 * "pl-PL,pl;q=0.9,en;q=0.8". Languages are tried in order of their q weight;
 * the first one we support wins, otherwise English.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const wanted = header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { language: tag.trim().toLowerCase().split("-")[0] ?? "", weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((entry) => entry.language && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  return wanted.map((entry) => entry.language).find(isLocale) ?? DEFAULT_LOCALE;
}

/** The language to show: a choice made in Settings wins, otherwise the browser's. */
export function pickLocale(cookieValue: string | undefined, acceptLanguage: string | null | undefined): Locale {
  return isLocale(cookieValue) ? cookieValue : localeFromAcceptLanguage(acceptLanguage);
}

/** For Intl date and number formatting. */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-GB", pl: "pl-PL" };

/**
 * Polish has three plural forms: 1 karta, 2-4 karty (but 12-14 kart), 5+ kart.
 * English has two. `forms` = [one, few, many]; English uses [one, many, many].
 */
export function plural(count: number, forms: readonly [string, string, string]): string {
  const [one, few, many] = forms;
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return few;
  return many;
}
