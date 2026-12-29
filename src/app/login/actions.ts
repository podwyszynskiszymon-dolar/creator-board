"use server";

import { redirect } from "next/navigation";

import { publicEnv } from "@/lib/env";
import { safeNextPath } from "@/lib/safe-redirect";
import { forgotPasswordSchema, loginSchema, totpCodeSchema } from "@/lib/schemas/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getTheme } from "@/server/services/profile";
import { setRememberCookie, setThemeCookie } from "@/server/preference-cookies";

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
  // An unticked checkbox is simply missing from the form.
  const remember = formData.get("remember") === "on";

  const supabase = await createSupabaseServerClient({ remember });
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.status === 429 ? TOO_MANY : WRONG_LOGIN };
  await setRememberCookie(remember);

  // Bring this device's colors in line with the saved appearance settings.
  const theme = await getTheme(supabase, data.user.id);
  if (theme.ok) await setThemeCookie(theme.data);

  // If two-factor is on, requireUser() on the next page sends the user to
  // /login/verify first.
  redirect(safeNextPath(formData.get("next")));
}

export type ResetRequestState = { error: string | null; sent: boolean };

/**
 * "Forgot password?": asks Supabase to email a reset link. The answer is the
 * same whether or not the email has an account, so the form cannot be used to
 * find out who is registered. The link points to /auth/confirm.
 */
export async function requestPasswordReset(
  _previous: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Enter a valid email address.", sent: false };

  const supabase = await createSupabaseServerClient();
  // The email link goes through Supabase, then back to /auth/confirm with a
  // one-time code. The matching secret ("code verifier") is stored in a cookie
  // in THIS browser now, so the link must be opened in the same browser.
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/reset-password`,
  });
  if (error?.status === 429) return { error: TOO_MANY, sent: false };

  // Any other error (e.g. unknown email) is deliberately not shown.
  return { error: null, sent: true };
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
