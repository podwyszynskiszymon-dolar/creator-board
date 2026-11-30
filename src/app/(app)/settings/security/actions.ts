"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { publicEnv } from "@/lib/env";
import { changePasswordSchema, totpCodeSchema } from "@/lib/schemas/auth";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

export type ChangePasswordState = { error: string | null; done: boolean };

/**
 * Settings -> Security -> Change password.
 *
 * The current password is checked first, so someone who finds your laptop
 * unlocked cannot lock you out. The check uses a separate, throw-away client
 * that never touches your browser's session (which may be at the two-factor
 * level); that temporary session is signed out right away.
 */
export async function changePassword(_previous: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const user = await requireUser();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form.", done: false };
  if (!user.email) return { error: "Your account has no email address.", done: false };

  const verifier = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: wrongPassword } = await verifier.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });
  if (wrongPassword) {
    return {
      error:
        wrongPassword.status === 429
          ? "Too many attempts. Wait a few minutes and try again."
          : "Your current password is incorrect.",
      done: false,
    };
  }
  await verifier.auth.signOut({ scope: "local" });

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    current_password: parsed.data.currentPassword,
  });
  if (error) {
    if (error.code === "same_password") return { error: "The new password must be different.", done: false };
    if (error.code === "weak_password") return { error: "That password is too weak. Choose a longer one.", done: false };
    return { error: "Could not change the password. Try again.", done: false };
  }

  return { error: null, done: true };
}

// ---------------------------------------------------------------------------
// Two-factor login (authenticator app, "TOTP")
//
// 1. startTwoFactorSetup: Supabase creates a secret and a QR code. The factor
//    stays "unverified" (not active) until step 2.
// 2. confirmTwoFactorSetup: the user types the first code from their app. If it
//    matches, the factor becomes active and this session is upgraded to "aal2".
// 3. turnOffTwoFactor: needs a fresh code, so a stolen session alone cannot
//    switch it off. Supabase also requires an aal2 session for this.
// ---------------------------------------------------------------------------

export type TwoFactorSetup =
  | { ok: true; factorId: string; qrCode: string; secret: string }
  | { ok: false; error: string };

export type TwoFactorState = { error: string | null; done: boolean };

const factorIdSchema = z.uuid();

export async function startTwoFactorSetup(): Promise<TwoFactorSetup> {
  await requireUser();
  const supabase = await createSupabaseServerClient();

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { ok: false, error: "Could not load your security settings. Try again." };
  if (factors.totp.length > 0) return { ok: false, error: "Two-factor login is already on." };

  // Remove half-finished setups from earlier attempts (they were never active).
  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Authenticator app",
    issuer: "Creator Board",
  });
  if (error || data.type !== "totp") return { ok: false, error: "Could not start the setup. Try again." };

  return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function confirmTwoFactorSetup(_previous: TwoFactorState, formData: FormData): Promise<TwoFactorState> {
  await requireUser();
  const factorId = factorIdSchema.safeParse(formData.get("factorId"));
  const code = totpCodeSchema.safeParse(formData.get("code"));
  if (!factorId.success) return { error: "Start the setup again.", done: false };
  if (!code.success) return { error: code.error.issues[0]?.message ?? "Enter the 6-digit code.", done: false };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factorId.data, code: code.data });
  if (error) {
    return {
      error:
        error.status === 429
          ? "Too many attempts. Wait a few minutes and try again."
          : "That code is not valid. Check that your phone's clock is correct and try again.",
      done: false,
    };
  }

  revalidatePath("/settings/security");
  return { error: null, done: true };
}

export async function turnOffTwoFactor(_previous: TwoFactorState, formData: FormData): Promise<TwoFactorState> {
  await requireUser();
  const code = totpCodeSchema.safeParse(formData.get("code"));
  if (!code.success) return { error: code.error.issues[0]?.message ?? "Enter the 6-digit code.", done: false };

  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp[0];
  if (!factor) return { error: "Two-factor login is already off.", done: false };

  const { error: codeError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.data });
  if (codeError) {
    return {
      error: codeError.status === 429 ? "Too many attempts. Wait a few minutes and try again." : "That code is not valid.",
      done: false,
    };
  }

  const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
  if (error) return { error: "Could not turn off two-factor login. Try again.", done: false };

  revalidatePath("/settings/security");
  return { error: null, done: true };
}
