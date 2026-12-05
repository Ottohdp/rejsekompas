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
    // Integration tests hit real services; run them with `npm run test:integration`.
    exclude: ["**/node_modules/**", "**/dist/**", "tests/integration/**"],
  },
});
