import { defineConfig, devices } from "@playwright/test";

import { E2E_PORT, E2E_URL, loadTestEnv } from "./tests/e2e/test-env";

/**
 * Browser tests (npm run test:e2e) and the demo video (npm run demo:video).
 * Playwright starts its own copy of the app on port 3100, wired to the TEST
 * Supabase project, never the real one (see tests/e2e/test-env.ts).
 * Stop your own `npm run dev` first: Next.js allows one dev server per folder.
 */
const testProject = loadTestEnv();

export default defineConfig({
  testDir: "tests/e2e",
  // All tests share one test user and one database: one at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: E2E_URL,
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "e2e",
      testMatch: /.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    // The demo video records itself (tests/e2e/demo.video.ts); run it with npm run demo:video.
    { name: "demo", testMatch: /demo\.video\.ts/, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npx next dev --port ${E2E_PORT}`,
    url: `${E2E_URL}/login`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      // Real environment variables win over .env.local in Next.js.
      NEXT_PUBLIC_SUPABASE_URL: testProject.supabaseUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: testProject.publishableKey,
      NEXT_PUBLIC_SITE_URL: E2E_URL,
      // This copy of the app never gets an admin key (account deletion is not tested here).
      SUPABASE_SECRET_KEY: "",
    },
  },
});
