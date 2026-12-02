import "server-only";

import { z } from "zod";

/**
 * Server-only secrets. "server-only" makes the build fail if any browser code
 * imports this file, so the secret key can never be bundled for the browser.
 *
 * Read on first use (not at start-up): only account deletion and sign-up links
 * for invited people need the secret key, and the rest of the app keeps working
 * while it is not set up yet.
 */
const serverEnvSchema = z.object({
  // Supabase secret key (Dashboard -> Project Settings -> API Keys). It bypasses
  // row-level security, so it is used for two things only: deleting the account and
  // making a sign-up link for a newly invited person (src/server/db/admin-client.ts).
  SUPABASE_SECRET_KEY: z.string().startsWith("sb_secret_"),
});

export function serverEnv(): z.infer<typeof serverEnvSchema> {
  const parsed = serverEnvSchema.safeParse({ SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY });
  if (!parsed.success) {
    // Only the variable name is printed, never a value.
    throw new Error("Invalid or missing environment variable: SUPABASE_SECRET_KEY. See .env.example.");
  }
  return parsed.data;
}
