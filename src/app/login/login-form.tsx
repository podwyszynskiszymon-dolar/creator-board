"use client";

import Link from "next/link";
import { useActionState, useState, useSyncExternalStore, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema } from "@/lib/schemas/auth";

import { login, type FormState } from "./actions";

type FieldErrors = Partial<Record<"email" | "password", string>>;

/**
 * Runs in the browser ("use client"). It checks the form with the same
 * loginSchema as the server, to show mistakes instantly; the server checks
 * again because the browser can be bypassed.
 */
const LINK_PROBLEM = "That link is invalid or has expired. Request a new one.";

/**
 * Supabase reports email-link problems in the URL "#..." part, which only the
 * browser can see (it is never sent to the server). It holds only error text,
 * no secrets. Only a fixed message is shown, never text from the URL.
 */
function subscribeToNothing() {
  return () => {};
}
function hashHasLinkError() {
  return /(^#|&)error_code=/.test(window.location.hash);
}

export function LoginForm({
  next,
  notice,
  info,
}: {
  next: string;
  notice?: string | undefined;
  /** A neutral message (not an error), e.g. after the account was deleted. */
  info?: string | undefined;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(login, { error: notice ?? null });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const linkError = useSyncExternalStore(subscribeToNothing, hashHasLinkError, () => false);

  const message = state.error ?? (linkError ? LINK_PROBLEM : null);

  function checkBeforeSending(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const result = loginSchema.safeParse({ email: data.get("email"), password: data.get("password") });
    if (result.success) {
      setFieldErrors({});
      return;
    }
    event.preventDefault();
    const errors: FieldErrors = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if ((field === "email" || field === "password") && !errors[field]) errors[field] = issue.message;
    }
    setFieldErrors(errors);
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Log in</CardTitle>
        <CardDescription>Creator Board</CardDescription>
      </CardHeader>
      <CardContent>
        {info && (
          <p role="status" className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm">
            {info}
          </p>
        )}
        <form action={formAction} onSubmit={checkBeforeSending} noValidate className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />

          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={fieldErrors.email ? "email-error" : undefined}
            />
            {fieldErrors.email && (
              <p id="email-error" className="text-sm text-destructive">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              aria-invalid={fieldErrors.password ? true : undefined}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
            />
            {fieldErrors.password && (
              <p id="password-error" className="text-sm text-destructive">
                {fieldErrors.password}
              </p>
            )}
          </div>

          {message && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )}

          <Button type="submit" disabled={pending}>
            {pending ? "Logging in…" : "Log in"}
          </Button>
          <Link
            href="/login/forgot"
            className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}
