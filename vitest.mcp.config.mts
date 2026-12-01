import { fileURLToPath } from "node:url";

import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

/**
 * MCP tool tests (npm run test:mcp): the real tools, through the real MCP
 * handler, against the TEST Supabase project. tests/mcp/setup-env.ts swaps the
 * public Supabase settings to the test project before any app code loads.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" refuses to load outside Next.js's server build; in these
      // server-side tests the empty stand-in it ships with is used instead.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    include: ["tests/mcp/**/*.test.ts"],
    env: loadEnv("test", process.cwd(), ""),
    setupFiles: ["tests/mcp/setup-env.ts"],
    // All files share the test project, so they run one after another.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
