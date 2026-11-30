"use client";

import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logout } from "@/app/(app)/actions";

import { verifyCode, type FormState } from "../actions";

export function VerifyForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(verifyCode, { error: null });

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Two-factor code</CardTitle>
        <CardDescription>Enter the 6-digit code from your authenticator app.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="code">Code</Label>
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
            />
          </div>

          {state.error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}

          <Button type="submit" disabled={pending}>
            {pending ? "Checking…" : "Continue"}
          </Button>
        </form>
        <form action={logout}>
          <Button type="submit" variant="ghost" className="w-full">
            Cancel and log out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
