"use client";

import { useActionState, useState, type FormEvent } from "react";

import { FormField, firstErrorPerField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { newPasswordSchema } from "@/lib/schemas/auth";

import { setNewPassword, type PasswordFormState } from "./actions";

export function NewPasswordForm() {
  const { t, msg } = useI18n();
  const [state, formAction, pending] = useActionState<PasswordFormState, FormData>(setNewPassword, { error: null });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function checkBeforeSending(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const result = newPasswordSchema.safeParse({ password: data.get("password"), confirm: data.get("confirm") });
    if (result.success) {
      setFieldErrors({});
      return;
    }
    event.preventDefault();
    setFieldErrors(firstErrorPerField(result.error.issues));
  }

  return (
    <form action={formAction} onSubmit={checkBeforeSending} noValidate className="flex flex-col gap-4">
      <FormField
        name="password"
        label={t.auth.newPassword}
        type="password"
        autoComplete="new-password"
        required
        error={fieldErrors.password}
      />
      <FormField
        name="confirm"
        label={t.auth.repeatPassword}
        type="password"
        autoComplete="new-password"
        required
        error={fieldErrors.confirm}
      />
      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{msg(state.error)}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? t.common.saving : t.auth.saveNewPassword}
      </Button>
    </form>
  );
}
