"use server";

import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";
import { changePasswordSchema } from "@/lib/schemas/auth";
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
