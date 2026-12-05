import { defineConfig } from "vitest/config";
import path from "path";

// Integration tests talk to real external services (the local Trip.com
// scraper on :8000) and are therefore kept out of the default `npm test`
// run. Execute them explicitly with `npm run test:integration`.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["tests/integration/**/*.test.ts"],
    env: {
      ENABLE_SCRAPING: "true",
    },
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
