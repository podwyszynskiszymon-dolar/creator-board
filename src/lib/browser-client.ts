import { createBrowserClient } from "@supabase/ssr";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/server/db/database.types";

/**
 * Supabase client for the browser. Used only to upload photo files straight
 * to Storage with one-time tokens the server handed out, so big files never
 * pass through our server. It holds only the public URL and publishable key;
 * row-level security and the storage rules still apply.
 */
export function createSupabaseBrowserClient() {
  // @supabase/ssr reuses one instance, however often this is called.
  return createBrowserClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
