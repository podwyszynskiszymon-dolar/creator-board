"use client";

import { useActionState, useState } from "react";

import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { deleteAccountAction, type DeleteAccountState } from "./actions";

/**
 * The "danger zone" form. The button stays off until the box is ticked; the
 * server checks the password (and code) again either way. On success the
 * server sends the browser to the login page, so there is no success state here.
 */
export function DeleteAccountForm({ twoFactorOn }: { twoFactorOn: boolean }) {
  const [understood, setUnderstood] = useState(false);
  const [state, formAction, pending] = useActionState<DeleteAccountState, FormData>(deleteAccountAction, { error: null });

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormField name="password" label="Your password" type="password" autoComplete="current-password" required />
      {twoFactorOn && (
        <FormField
          name="code"
          label="6-digit code from your authenticator app"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
        />
      )}
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="confirm"
          checked={understood}
          onChange={(event) => setUnderstood(event.currentTarget.checked)}
          className="mt-0.5 size-5 shrink-0 accent-destructive"
        />
        <span>I understand this permanently deletes my account, all my boards, cards, photos and history. It cannot be undone.</span>
      </label>
      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" variant="destructive" disabled={!understood || pending} className="self-start max-sm:h-10">
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
