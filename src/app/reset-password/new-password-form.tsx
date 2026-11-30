"use client";

import { useActionState, useState, type FormEvent } from "react";

import { FormField, firstErrorPerField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { newPasswordSchema } from "@/lib/schemas/auth";

import { setNewPassword, type PasswordFormState } from "./actions";

export function NewPasswordForm() {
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
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Choose a new password</CardTitle>
        <CardDescription>At least 12 characters. A short sentence works well.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} onSubmit={checkBeforeSending} noValidate className="flex flex-col gap-4">
          <FormField
            name="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            error={fieldErrors.password}
          />
          <FormField
            name="confirm"
            label="Repeat new password"
            type="password"
            autoComplete="new-password"
            required
            error={fieldErrors.confirm}
          />
          {state.error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save new password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
