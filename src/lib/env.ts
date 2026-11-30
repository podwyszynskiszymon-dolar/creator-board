import { z } from "zod";

/**
 * Public environment variables (safe to reach the browser).
 *
 * Each variable is read with its full literal name (process.env.NEXT_PUBLIC_...)
 * because Next.js only inlines NEXT_PUBLIC_ values it can see written out in code.
 * Parsing with zod makes the app fail fast with a clear message when a value is
 * missing or malformed, instead of failing later with a confusing error.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith("sb_publishable_"),
});

const parsed = publicEnvSchema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});

if (!parsed.success) {
  // Only variable names are printed, never their values.
  const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Invalid or missing environment variables: ${names}. See .env.example.`);
}

export const publicEnv = parsed.data;
