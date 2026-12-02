"use client";

import { useActionState, useRef, useState, type FormEvent } from "react";

import { FormField, firstErrorPerField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { changePasswordSchema } from "@/lib/schemas/auth";

import { changePassword, type ChangePasswordState } from "./actions";

export function ChangePasswordForm() {
  const { t, msg } = useI18n();
  const formRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<ChangePasswordState, FormData>(
    async (previous, formData) => {
      const result = await changePassword(previous, formData);
      if (result.done) formRef.current?.reset();
      return result;
    },
    { error: null, done: false },
  );

  function checkBeforeSending(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const result = changePasswordSchema.safeParse({
      currentPassword: data.get("currentPassword"),
      password: data.get("password"),
      confirm: data.get("confirm"),
    });
    if (result.success) {
      setFieldErrors({});
      return;
    }
    event.preventDefault();
    setFieldErrors(firstErrorPerField(result.error.issues));
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={checkBeforeSending} noValidate className="flex flex-col gap-4">
      <FormField
        name="currentPassword"
        label={t.settings.currentPassword}
        type="password"
        autoComplete="current-password"
        required
        error={fieldErrors.currentPassword}
      />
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
      {state.done && (
        <Alert role="status">
          <AlertDescription>{t.settings.passwordChanged}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? t.common.saving : t.settings.changePassword}
      </Button>
    </form>
  );
}
