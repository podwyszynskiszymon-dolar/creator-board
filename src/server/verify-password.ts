import "server-only";

import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";

export type PasswordCheck = { ok: true } | { ok: false; error: string };

/**
 * Checks a password again before a sensitive change (new password, deleting the
 * account), so someone who finds your laptop unlocked cannot do either.
 *
 * Uses a separate, throw-away client that never touches the browser's session
 * (which may be at the two-factor level); its temporary session is signed out
 * right away.
 */
export async function verifyPassword(email: string, password: string): Promise<PasswordCheck> {
  const verifier = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await verifier.auth.signInWithPassword({ email, password });
  if (error) {
    return {
      ok: false,
      error: error.status === 429 ? "Too many attempts. Wait a few minutes and try again." : "Your password is incorrect.",
    };
  }
  await verifier.auth.signOut({ scope: "local" });
  return { ok: true };
}
