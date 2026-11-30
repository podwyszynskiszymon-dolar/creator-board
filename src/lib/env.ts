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
  // This app's own address, used to build links in emails. Taken from config,
  // never from the request, so a forged Host header cannot redirect reset links.
  NEXT_PUBLIC_SITE_URL: z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, "")),
});

const parsed = publicEnvSchema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

if (!parsed.success) {
  // Only variable names are printed, never their values.
  const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Invalid or missing environment variables: ${names}. See .env.example.`);
}

export const publicEnv = parsed.data;
