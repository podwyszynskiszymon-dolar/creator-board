/**
 * Settings for the browser tests and the demo video. Loaded by
 * playwright.config.ts BEFORE anything else, from .env.test.local only.
 *
 * The app copy that Playwright starts gets the TEST project's address and key
 * as real environment variables; Next.js gives those priority over .env.local
 * (which points at the real project). The run stops if anything still points
 * at the real project.
 */

const DEV_PROJECT_REF = "hokipmljmdxyeuzxxaia";

export const E2E_PORT = 3100;
export const E2E_URL = `http://localhost:${E2E_PORT}`;

export function loadTestEnv(): { supabaseUrl: string; publishableKey: string } {
  process.loadEnvFile(".env.test.local");
  // .trim(): a Windows-edited .env file can leave an invisible carriage return at the end of each value.
  const ref = process.env.TEST_PROJECT_REF?.trim();
  const supabaseUrl = process.env.TEST_SUPABASE_URL?.trim();
  const publishableKey = process.env.TEST_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!ref || !supabaseUrl || !publishableKey) {
    throw new Error(
      "TEST_PROJECT_REF, TEST_SUPABASE_URL and TEST_SUPABASE_PUBLISHABLE_KEY must be set in .env.test.local.",
    );
  }
  if (ref === DEV_PROJECT_REF || supabaseUrl.includes(DEV_PROJECT_REF)) {
    throw new Error("Refusing to run: the browser test settings point at the real development project.");
  }
  if (!supabaseUrl.includes(ref)) throw new Error("TEST_SUPABASE_URL does not belong to TEST_PROJECT_REF.");
  return { supabaseUrl, publishableKey };
}
