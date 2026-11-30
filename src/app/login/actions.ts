"use server";

import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { loginSchema, totpCodeSchema } from "@/lib/schemas/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

/**
 * Server Actions for signing in. A Server Action is a function that runs on
 * the server when a form is submitted - like a backend workflow in Bubble or
 * an API endpoint in Xano, but called directly from the form.
 *
 * Treat them as public endpoints: anyone can call them with any data, so
 * everything is validated here again, even though the form checks it too.
 */

export type FormState = { error: string | null };

// Same message for "unknown email" and "wrong password", so nobody can use the
// login form to find out which email addresses have an account.
const WRONG_LOGIN = "Email or password is incorrect.";
const TOO_MANY = "Too many attempts. Wait a few minutes and try again.";

export async function login(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: WRONG_LOGIN };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.status === 429 ? TOO_MANY : WRONG_LOGIN };

  // If two-factor is on, requireUser() on the next page sends the user to
  // /login/verify first.
  redirect(safeNextPath(formData.get("next")));
}

export async function verifyCode(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = totpCodeSchema.safeParse(formData.get("code"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Enter the 6-digit code." };

  const supabase = await createSupabaseServerClient();

  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) redirect("/login");

  // The user's confirmed authenticator app (only one is allowed in this app).
  const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp[0];
  if (factorsError || !factor) redirect("/");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: parsed.data });
  if (error) {
    return {
      error: error.status === 429 ? TOO_MANY : "That code is not valid. Check that your phone's clock is correct and try again.",
    };
  }

  redirect(safeNextPath(formData.get("next")));
}
