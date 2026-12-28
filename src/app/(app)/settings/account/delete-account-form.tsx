"use client";

import { useActionState, useState } from "react";

import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useI18n } from "@/i18n/client";

import { deleteAccountAction, type DeleteAccountState } from "./actions";

/**
 * The "danger zone" form. The button stays off until the box is ticked; the
 * server checks the password (and code) again either way. On success the
 * server sends the browser to the login page, so there is no success state here.
 */
export function DeleteAccountForm({ twoFactorOn }: { twoFactorOn: boolean }) {
  const { t, msg } = useI18n();
  const [understood, setUnderstood] = useState(false);
  const [state, formAction, pending] = useActionState<DeleteAccountState, FormData>(deleteAccountAction, { error: null });

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormField name="password" label={t.settings.yourPassword} type="password" autoComplete="current-password" required />
      {twoFactorOn && (
        <FormField
          name="code"
          label={t.settings.authenticatorCode}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
        />
      )}
      <label className="flex items-start gap-3 text-sm">
        <Checkbox
          name="confirm"
          checked={understood}
          onCheckedChange={setUnderstood}
          className="data-checked:border-destructive data-checked:bg-destructive"
        />
        <span>{t.settings.deleteUnderstand}</span>
      </label>
      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{msg(state.error)}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" variant="destructive" disabled={!understood || pending} className="self-start">
        {pending ? t.settings.deleting : t.settings.deleteMyAccount}
      </Button>
    </form>
  );
}
