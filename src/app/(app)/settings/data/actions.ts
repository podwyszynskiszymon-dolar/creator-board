"use server";

import { redirect } from "next/navigation";

import { deleteAccountSchema, totpCodeSchema } from "@/lib/schemas/auth";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { deleteAccount } from "@/server/services/account";
import { verifyPassword } from "@/server/verify-password";

export type DeleteAccountState = { error: string | null };

/**
 * Settings -> Your data -> Delete account. A public endpoint like every Server
 * Action, so everything is checked here on the server, in this order:
 * signed in -> form filled in -> password -> 6-digit code (if two-factor is on)
 * -> delete (files first, then the account; see services/account.ts).
 */
export async function deleteAccountAction(_previous: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  const user = await requireUser();

  const parsed = deleteAccountSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  if (!user.email) return { error: "Your account has no email address." };

  const password = await verifyPassword(user.email, parsed.data.password);
  if (!password.ok) return { error: password.error };

  const supabase = await createSupabaseServerClient();
  const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
  if (factorError) return { error: "Could not check your security settings. Try again." };

  // Two-factor on: a fresh code is needed too, so a password alone (or a stolen session) is not enough.
  const factor = factors.totp[0];
  if (factor) {
    const code = totpCodeSchema.safeParse(formData.get("code"));
    if (!code.success) return { error: code.error.issues[0]?.message ?? "Enter the 6-digit code." };
    const { error: codeError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.data });
    if (codeError) {
      return {
        error: codeError.status === 429 ? "Too many attempts. Wait a few minutes and try again." : "That code is not valid.",
      };
    }
  }

  const result = await deleteAccount(supabase, user.id);
  if (!result.ok) return { error: result.error };

  // The account is gone; clear this browser's login cookies (the server side may already have no session).
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?deleted=1");
}
