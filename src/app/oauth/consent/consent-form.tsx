"use client";

import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

import { decideConsent, type ConsentState } from "./actions";

/** Allow / Deny. Both buttons submit the same form; the pressed one sets "decision". */
export function ConsentForm({ authorizationId }: { authorizationId: string }) {
  const { t, msg } = useI18n();
  const [state, formAction, pending] = useActionState<ConsentState, FormData>(decideConsent, { error: null });

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="authorizationId" value={authorizationId} />
      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{msg(state.error)}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="submit" name="decision" value="deny" variant="outline" disabled={pending} className="max-sm:h-10">
          {t.auth.deny}
        </Button>
        <Button type="submit" name="decision" value="approve" disabled={pending} className="max-sm:h-10">
          {pending ? t.auth.connecting : t.auth.allow}
        </Button>
      </div>
    </form>
  );
}
