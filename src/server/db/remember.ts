import type { CookieOptions } from "@supabase/ssr";

/**
 * "Remember me". Supabase writes its login cookies with a 400-day lifetime.
 * When the box was left unticked at login, this small cookie (value "0") is
 * set, and every later write of the login cookies drops the lifetime, so the
 * browser forgets the login when it closes (a "session cookie").
 */
export const REMEMBER_COOKIE = "cb_remember";

/** True unless the person chose not to be remembered. */
export function remembers(cookieValue: string | undefined): boolean {
  return cookieValue !== "0";
}

/** The options to write a login cookie with. Removals (maxAge 0) are left alone. */
export function withRemember(options: CookieOptions, remember: boolean): CookieOptions {
  if (remember || options.maxAge === 0) return options;
  // A copy without the lifetime fields (the library's own options object stays untouched).
  const copy = { ...options };
  delete copy.maxAge;
  delete copy.expires;
  return copy;
}
