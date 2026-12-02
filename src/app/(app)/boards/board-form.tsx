"use client";

import { useActionState, useState, type FormEvent } from "react";

import { BoardIcon, DOT_COLOR } from "@/components/board-icon";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { BOARD_ICONS, boardNameSchema, PALETTE } from "@/lib/schemas/boards";
import { cn } from "@/lib/utils";

import type { BoardFormState } from "./actions";

type BoardFormProps = {
  action: (previous: BoardFormState, formData: FormData) => Promise<BoardFormState>;
  submitLabel: string;
  defaults?: { id: string; name: string; color: string; icon: string; key?: string };
};

const PICKED = "has-checked:ring-2 has-checked:ring-primary has-checked:ring-offset-2 has-checked:ring-offset-background";
const FOCUS = "has-focus-visible:outline-2 has-focus-visible:outline-ring";

/** Name, color and icon of a board. Used by "New board" and "Board settings". */
export function BoardForm({ action, submitLabel, defaults }: BoardFormProps) {
  const { t, msg } = useI18n();
  const [state, formAction, pending] = useActionState(action, { error: null });
  const [nameError, setNameError] = useState<string | undefined>();

  function checkBeforeSending(event: FormEvent<HTMLFormElement>) {
    const result = boardNameSchema.safeParse(new FormData(event.currentTarget).get("name"));
    if (result.success) {
      setNameError(undefined);
      return;
    }
    event.preventDefault();
    setNameError(result.error.issues[0]?.message);
  }

  return (
    <form action={formAction} onSubmit={checkBeforeSending} noValidate className="flex flex-col gap-6">
      {defaults && <input type="hidden" name="id" value={defaults.id} />}

      <FormField
        name="name"
        label={t.boardSettings.name}
        defaultValue={defaults?.name}
        maxLength={60}
        required
        autoComplete="off"
        error={nameError}
      />

      {defaults?.key && (
        <div className="flex flex-col gap-1.5">
          <FormField
            name="key"
            label={t.boardSettings.keyLabel}
            defaultValue={defaults.key}
            maxLength={5}
            autoComplete="off"
            className="w-32 uppercase"
            aria-describedby="key-help"
          />
          <p id="key-help" className="text-xs text-muted-foreground">
            {t.boardSettings.keyHelp(defaults.key)}
          </p>
        </div>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t.boardSettings.color}</legend>
        <div className="flex flex-wrap gap-3">
          {PALETTE.map((color) => (
            <label key={color} className={cn("cursor-pointer rounded-full", PICKED, FOCUS)}>
              <input
                type="radio"
                name="color"
                value={color}
                defaultChecked={(defaults?.color ?? "indigo") === color}
                className="sr-only"
              />
              <span className={cn("block size-7 rounded-full", DOT_COLOR[color])} aria-hidden="true" />
              <span className="sr-only">{t.colors[color]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t.boardSettings.icon}</legend>
        <div className="grid grid-cols-8 gap-2">
          {BOARD_ICONS.map((icon) => (
            <label
              key={icon}
              title={icon}
              className={cn("flex cursor-pointer items-center justify-center rounded-md border p-2", PICKED, FOCUS)}
            >
              <input
                type="radio"
                name="icon"
                value={icon}
                defaultChecked={(defaults?.icon ?? "layout-grid") === icon}
                className="sr-only"
              />
              <BoardIcon icon={icon} color="slate" className="size-5 text-foreground" />
              <span className="sr-only">{icon}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{msg(state.error)}</AlertDescription>
        </Alert>
      )}
      {state.saved && (
        <Alert role="status">
          <AlertDescription>{t.common.saved}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" disabled={pending} className="self-start">
        {pending ? t.common.saving : submitLabel}
      </Button>
    </form>
  );
}
