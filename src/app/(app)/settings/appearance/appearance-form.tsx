"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ACCENTS, type Accent, type Theme, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { saveAppearance, type AppearanceState } from "./actions";

const MODES: { value: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "Same as device", Icon: Monitor },
];

/** Literal class names so Tailwind includes them. */
const SWATCH: Record<Accent, string> = {
  slate: "bg-neutral-800 dark:bg-neutral-200",
  blue: "bg-blue-600 dark:bg-blue-400",
  indigo: "bg-indigo-600 dark:bg-indigo-400",
  violet: "bg-violet-600 dark:bg-violet-400",
  teal: "bg-teal-600 dark:bg-teal-400",
  pink: "bg-pink-600 dark:bg-pink-400",
};

const ACCENT_LABEL: Record<Accent, string> = {
  slate: "Neutral",
  blue: "Blue",
  indigo: "Indigo",
  violet: "Violet",
  teal: "Teal",
  pink: "Pink",
};

/**
 * Plain radio buttons styled as cards: they work with the keyboard and
 * screen readers out of the box, and the form also works without JavaScript.
 */
export function AppearanceForm({ current }: { current: Theme }) {
  const [state, formAction, pending] = useActionState<AppearanceState, FormData>(saveAppearance, {
    error: null,
    saved: false,
  });

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Theme</legend>
        <div className="grid grid-cols-3 gap-2">
          {MODES.map(({ value, label, Icon }) => (
            <label
              key={value}
              className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-3 text-sm has-checked:border-primary has-checked:ring-2 has-checked:ring-primary/30 has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input type="radio" name="mode" value={value} defaultChecked={current.mode === value} className="sr-only" />
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Accent color</legend>
        <div className="flex flex-wrap gap-3">
          {ACCENTS.map((accent) => (
            <label
              key={accent}
              className="flex cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm has-checked:border-primary has-checked:ring-2 has-checked:ring-primary/30 has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="accent"
                value={accent}
                defaultChecked={current.accent === accent}
                className="sr-only"
              />
              <span className={cn("size-5 rounded-full", SWATCH[accent])} aria-hidden="true" />
              {ACCENT_LABEL[accent]}
            </label>
          ))}
        </div>
      </fieldset>

      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {state.saved && (
        <Alert role="status">
          <AlertDescription>Saved. Your other devices pick this up the next time you log in there.</AlertDescription>
        </Alert>
      )}

      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Saving…" : "Save appearance"}
      </Button>
    </form>
  );
}
