/**
 * Runs before every MCP tool test file, BEFORE any app code is imported.
 *
 * Vitest also loads .env.local, whose NEXT_PUBLIC_SUPABASE_* values point at the
 * REAL development project. The tools read those values, so here they are
 * replaced with the TEST project's, and the run stops if anything still points
 * at the real project.
 */

const DEV_PROJECT_REF = "hokipmljmdxyeuzxxaia";

// .trim(): a Windows-edited .env file can leave an invisible carriage return at the end of each value.
const ref = process.env.TEST_PROJECT_REF?.trim();
const url = process.env.TEST_SUPABASE_URL?.trim();
const key = process.env.TEST_SUPABASE_PUBLISHABLE_KEY?.trim();

if (!ref || !url || !key) {
  throw new Error(
    "TEST_PROJECT_REF, TEST_SUPABASE_URL and TEST_SUPABASE_PUBLISHABLE_KEY must be set in .env.test.local (see .env.test.example).",
  );
}
if (ref === DEV_PROJECT_REF || url.includes(DEV_PROJECT_REF)) {
  throw new Error("Refusing to run: the MCP test settings point at the real development project.");
}
if (!url.includes(ref)) {
  throw new Error("TEST_SUPABASE_URL does not belong to TEST_PROJECT_REF.");
}

process.env.NEXT_PUBLIC_SUPABASE_URL = url;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
