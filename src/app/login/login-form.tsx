"use client";

import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import Link from "next/link";
import {
  useActionState,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    login,
    { error: notice ?? null },
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const linkError = useSyncExternalStore(
    subscribeToNothing,
    hashHasLinkError,
    () => false,
  );

  const message = state.error ?? (linkError ? LINK_PROBLEM : null);

  function checkBeforeSending(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const result = loginSchema.safeParse({
      email: data.get("email"),
      password: data.get("password"),
    });
    if (result.success) {
      setFieldErrors({});
      return;
    }
    event.preventDefault();
    const errors: FieldErrors = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if ((field === "email" || field === "password") && !errors[field])
        errors[field] = issue.message;
    }
    setFieldErrors(errors);
  }

  return (
    <>
      {info && (
        <p role="status" className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm">
          {info}
        </p>
      )}
      <form
        action={formAction}
        onSubmit={checkBeforeSending}
        noValidate
        className="flex flex-col gap-5"
      >
        <input type="hidden" name="next" value={next} />

        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className={ICON} aria-hidden="true" />
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              className="h-12 pl-10"
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={fieldErrors.email ? "email-error" : undefined}
            />
          </div>
          {fieldErrors.email && (
            <p id="email-error" className="text-sm text-destructive">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className={ICON} aria-hidden="true" />
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className="h-12 pr-12 pl-10"
              aria-invalid={fieldErrors.password ? true : undefined}
              aria-describedby={
                fieldErrors.password ? "password-error" : undefined
              }
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {showPassword ? (
                <EyeOff className="size-5" aria-hidden="true" />
              ) : (
                <Eye className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p id="password-error" className="text-sm text-destructive">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-10 items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              name="remember"
              defaultChecked
              className="size-5 rounded accent-primary"
            />
            Remember me
          </label>
          <Link
            href="/login/forgot"
            className="flex min-h-10 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        {message && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        <Button type="submit" disabled={pending} className="h-12 text-base">
          {pending ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </>
  );
}

const ICON =
  "pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground";
