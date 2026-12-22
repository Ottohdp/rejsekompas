import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/isolate-disk.ts"],
    globals: true,
    // API integration tests use a separate Node environment; run npm run test:integration.
    // The livepilot test hits the real api.ktemia.com and burns the free-tier quota,
    // so it is excluded here and only runs via npm run test:livepilot.
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "tests/integration/**",
      "**/ktemia.livepilot.test.ts",
      "**/*.live.test.ts",
      "e2e/**",
      "experiments/**",
    ],
  },
});
