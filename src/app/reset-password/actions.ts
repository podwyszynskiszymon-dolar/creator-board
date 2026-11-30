"use server";

import { redirect } from "next/navigation";

import { newPasswordSchema } from "@/lib/schemas/auth";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

export type PasswordFormState = { error: string | null };

/**
 * Sets a new password after the user opened the reset link. The link signed
 * them in (a short "recovery" session), so requireUser() passes; if they have
 * two-factor on, they must enter their code first.
 */
export async function setNewPassword(_previous: PasswordFormState, formData: FormData): Promise<PasswordFormState> {
  await requireUser();

  const parsed = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    // Supabase refuses to "change" a password to the same value.
    if (error.code === "same_password") return { error: "Choose a password you have not used for this account." };
    if (error.code === "weak_password") return { error: "That password is too weak. Choose a longer one." };
    return { error: "Could not change the password. Request a new reset link and try again." };
  }

  redirect("/?password=changed");
}
