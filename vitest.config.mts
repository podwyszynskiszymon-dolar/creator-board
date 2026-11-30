import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Loads .env.test.local (gitignored) so tests can reach the TEST database.
    env: loadEnv("test", process.cwd(), ""),
    // Database tests share one test project, so run files one after another.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
