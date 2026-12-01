import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createSupabaseServerClient } from "./db/server-client";

export type CurrentUser = {
  id: string;
  email: string | null;
};

type AuthState =
  | { status: "signed-out" }
  | { status: "needs-second-factor"; user: CurrentUser }
  | { status: "signed-in"; user: CurrentUser };

/**
 * Works out who is making this request. Wrapped in React's cache(), so a page
 * and all its components share one check per request instead of repeating it.
 *
 * getClaims() verifies the login token's signature (Supabase recommends it for
 * protecting pages); a cookie someone edited by hand fails here.
 */
const getAuthState = cache(async (): Promise<AuthState> => {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return { status: "signed-out" };

  const user: CurrentUser = { id: data.claims.sub, email: data.claims.email ?? null };

  // If the user turned on two-factor login, a password alone is not enough:
  // this session must also have passed the code check (level "aal2").
  // - The level comes from the VERIFIED token (getClaims above).
  // - Whether two-factor is on comes from Supabase's server (getUser), never from
  //   the cookie: the user details stored in the cookie are not signed, so an edited
  //   cookie could otherwise claim "no two-factor" and skip the code. (Security pass,
  //   2026-12-01; this also removes Supabase's "getSession() could be insecure" warning.)
  if (data.claims.aal !== "aal2") {
    const { data: verified, error: userError } = await supabase.auth.getUser();
    if (userError || !verified.user) return { status: "signed-out" };
    const twoFactorOn = (verified.user.factors ?? []).some((factor) => factor.status === "verified");
    if (twoFactorOn) return { status: "needs-second-factor", user };
  }

  return { status: "signed-in", user };
});

/**
 * The one access check for protected pages and Server Actions. Call it at the
 * top of every one of them; never rely on the proxy alone.
 *
 * - Not signed in        -> sent to /login
 * - Code still needed    -> sent to /login/verify
 * - Signed in            -> returns the user
 */
export async function requireUser(): Promise<CurrentUser> {
  const state = await getAuthState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "needs-second-factor") redirect("/login/verify");
  return state.user;
}

/** For pages like /login that behave differently when someone is signed in. */
export async function getAuthStatus(): Promise<AuthState["status"]> {
  return (await getAuthState()).status;
}
