import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest } from "next/server";

import { publicEnv } from "@/lib/env";

import type { Database } from "./database.types";
import { REMEMBER_COOKIE, remembers, withRemember } from "./remember";

export type SessionUpdate = {
  cookies: { name: string; value: string; options: CookieOptions }[];
  headers: Record<string, string>;
};

/**
 * Called by src/proxy.ts on every page request (pattern from Supabase's
 * "Server-Side Auth for Next.js" guide).
 *
 * Login tokens are short-lived. getClaims() checks the token and, when it is
 * about to expire, gets a new one. The new token is written to the REQUEST
 * (so this render sees it) and returned so the proxy can also send it to the
 * browser. Server Components cannot set cookies, so this must happen here.
 *
 * This is NOT an access check. Pages and actions check access themselves with
 * requireUser() (src/server/auth.ts).
 */
export async function refreshSession(request: NextRequest): Promise<SessionUpdate> {
  const update: SessionUpdate = { cookies: [], headers: {} };
  const remember = remembers(request.cookies.get(REMEMBER_COOKIE)?.value);

  const supabase = createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          update.cookies = cookiesToSet.map((cookie) => ({ ...cookie, options: withRemember(cookie.options, remember) }));
          // Cache headers that stop CDNs from serving one user's login to another.
          update.headers = headers;
        },
      },
    },
  );

  // Supabase: do not put any code between creating the client and getClaims(),
  // otherwise users can be logged out at random.
  await supabase.auth.getClaims();

  return update;
}
