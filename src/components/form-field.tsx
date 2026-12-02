"use client";

import type { ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/client";
import { Label } from "@/components/ui/label";

type FormFieldProps = ComponentProps<typeof Input> & {
  name: string;
  label: string;
  error?: string | undefined;
};

/**
 * A labelled input with an optional error message underneath, wired up for
 * screen readers (aria-invalid + aria-describedby).
 */
export function FormField({ name, label, error, id, ...inputProps }: FormFieldProps) {
  // Error messages come from the shared (English) form rules; shown in the app's language.
  const { msg } = useI18n();
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {msg(error)}
        </p>
      )}
    </div>
  );
}

/** Turns zod issues into { fieldName: "first message" } for a form. */
export function firstErrorPerField(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}
