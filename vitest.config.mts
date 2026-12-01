import { fileURLToPath } from "node:url";

import { loadEnv } from "vite";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same "@/..." import shortcut as tsconfig.json.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // MCP tool tests need their own guarded setup (vitest.mcp.config.mts): never run them here.
    exclude: [...configDefaults.exclude, "tests/mcp/**"],
    // Loads .env.test.local (gitignored) so tests can reach the TEST database.
    env: loadEnv("test", process.cwd(), ""),
    // Database tests share one test project, so run files one after another.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
