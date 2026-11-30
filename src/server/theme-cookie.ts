import "server-only";

import { cookies } from "next/headers";

import { serializeTheme, THEME_COOKIE, type Theme } from "@/lib/theme";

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
