import "server-only";

import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/server/env";

import type { Database } from "./database.types";

/**
 * A Supabase client with the SECRET key. It ignores row-level security, so:
 * - it is created only for the two tasks the user's own login cannot do
 *   (Supabase only lets an admin do them): deleteAccount
 *   (src/server/services/account.ts) and the sign-up link for a new invited
 *   person (signUpLink in src/server/services/invites.ts);
 * - it is never used to read or change board data, and never kept between
 *   requests;
 * - "server-only" keeps it (and the key) out of the browser bundle.
 */
export function createAdminClient() {
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
