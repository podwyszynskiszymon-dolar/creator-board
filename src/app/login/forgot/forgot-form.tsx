"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { requestPasswordReset, type ResetRequestState } from "../actions";

export function ForgotForm() {
  const { t, msg } = useI18n();
  const [state, formAction, pending] = useActionState<ResetRequestState, FormData>(requestPasswordReset, {
    error: null,
    sent: false,
  });

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t.auth.forgotTitle}</CardTitle>
        <CardDescription>{t.auth.forgotText}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {state.sent ? (
          <Alert role="status">
            <AlertDescription>{t.auth.forgotSent}</AlertDescription>
          </Alert>
        ) : (
          <form action={formAction} className="flex flex-col gap-4">
            <FormField name="email" label={t.auth.email} type="email" autoComplete="username" required />
            {state.error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{msg(state.error)}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" disabled={pending}>
              {pending ? t.auth.sending : t.auth.sendLink}
            </Button>
          </form>
        )}
        <Link href="/login" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
          {t.auth.backToLogIn}
        </Link>
      </CardContent>
    </Card>
  );
}
