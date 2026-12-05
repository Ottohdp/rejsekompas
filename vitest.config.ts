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
    setupFiles: [],
    globals: true,
    // API integration tests use a separate Node environment; run npm run test:integration.
    exclude: ["**/node_modules/**", "**/dist/**", "tests/integration/**"],
  },
});
