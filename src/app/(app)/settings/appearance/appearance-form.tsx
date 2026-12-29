"use client";

import { Languages, Monitor, Moon, Sun } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { LANGUAGE_CHOICES, type LanguageChoice } from "@/i18n/locales";
import type { Theme, ThemeMode } from "@/lib/theme";

import { saveAppearance, type AppearanceState } from "./actions";

const MODE_ICON: Record<ThemeMode, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

const CARD =
  "flex cursor-pointer flex-col items-center gap-2 rounded-2xl bg-card shadow-panel p-3 text-center text-sm transition-colors has-checked:bg-brand-soft has-checked:font-semibold has-checked:text-brand-text has-checked:ring-1 has-checked:ring-brand has-focus-visible:ring-2 has-focus-visible:ring-ring";

/**
 * Plain radio buttons styled as cards: they work with the keyboard and
 * screen readers out of the box, and the form also works without JavaScript.
 * The mode is saved to the account; the language to this device.
 */
export function AppearanceForm({ current, language }: { current: Theme; language: LanguageChoice }) {
  const { t, msg } = useI18n();
  const [state, formAction, pending] = useActionState<AppearanceState, FormData>(saveAppearance, {
    error: null,
    saved: false,
  });
  const modeLabel: Record<ThemeMode, string> = { light: t.settings.light, dark: t.settings.dark, system: t.settings.sameAsDevice };
  // Language names are written in their own language, so everyone can find theirs.
  const languageLabel: Record<LanguageChoice, string> = { browser: t.settings.languageBrowser, en: "English", pl: "Polski" };

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t.settings.mode}</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["light", "dark", "system"] as const).map((value) => {
            const Icon = MODE_ICON[value];
            return (
              <label key={value} className={CARD}>
                <input type="radio" name="mode" value={value} defaultChecked={current.mode === value} className="sr-only" />
                <Icon className="size-5" aria-hidden="true" />
                {modeLabel[value]}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* The accent picker was removed in the 2026-12 redesign (one brand accent for
          everyone). The saved value is sent back unchanged so the profile stays valid. */}
      <input type="hidden" name="accent" value={current.accent} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t.settings.language}</legend>
        <div className="grid grid-cols-3 gap-2">
          {LANGUAGE_CHOICES.map((choice) => (
            <label key={choice} className={CARD} lang={choice === "browser" ? undefined : choice}>
              <input type="radio" name="language" value={choice} defaultChecked={language === choice} className="sr-only" />
              <Languages className="size-5" aria-hidden="true" />
              {languageLabel[choice]}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{t.settings.languageHint}</p>
      </fieldset>

      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{msg(state.error)}</AlertDescription>
        </Alert>
      )}
      {state.saved && (
        <Alert role="status">
          <AlertDescription>{t.settings.appearanceSaved}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" disabled={pending} className="self-start">
        {pending ? t.common.saving : t.settings.saveAppearance}
      </Button>
    </form>
  );
}
