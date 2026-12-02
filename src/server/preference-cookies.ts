import "server-only";

import { cookies } from "next/headers";

import { serializeTheme, THEME_COOKIE, type Theme } from "@/lib/theme";
import { REMEMBER_COOKIE } from "@/server/db/remember";

/**
 * Stores the appearance choice in a cookie. Not sensitive (just "dark.indigo"),
 * so it does not need to be hidden from the page, but it is still limited to
 * this site and sent only over HTTPS in production.
 */
export async function setThemeCookie(theme: Theme): Promise<void> {
  const store = await cookies();
  store.set(THEME_COOKIE, serializeTheme(theme), {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 365,
  });
}

/**
 * Remembers the "Remember me" choice made at login (see src/server/db/remember.ts).
 * Not ticked: "0", itself a session cookie, so it goes away with the login cookies.
 * Ticked: removed, which is the default (remember).
 */
export async function setRememberCookie(remember: boolean): Promise<void> {
  const store = await cookies();
  if (remember) {
    store.delete(REMEMBER_COOKIE);
    return;
  }
  store.set(REMEMBER_COOKIE, "0", {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  });
}
