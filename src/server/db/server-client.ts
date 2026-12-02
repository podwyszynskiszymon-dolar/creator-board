import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { publicEnv } from "@/lib/env";

import type { Database } from "./database.types";
import { REMEMBER_COOKIE, remembers, withRemember } from "./remember";

/**
 * Supabase client for Server Components, Server Actions and route handlers.
 *
 * It acts as the signed-in user (their login is read from cookies), so every
 * query is filtered by row-level security. Create a new one per request;
 * never share it between users.
 *
 * `remember` is only passed by the login action (the "Remember me" box);
 * otherwise the choice made at login is read from its cookie.
 */
export async function createSupabaseServerClient(options: { remember?: boolean } = {}) {
  const cookieStore = await cookies();
  const remember = options.remember ?? remembers(cookieStore.get(REMEMBER_COOKIE)?.value);

  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, withRemember(options, remember)),
            );
          } catch {
            // Server Components cannot write cookies. That is fine: src/proxy.ts
            // already refreshed the session before this page started rendering.
          }
        },
      },
    },
  );
}
