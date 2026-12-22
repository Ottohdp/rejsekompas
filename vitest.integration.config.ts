import { defineConfig } from "vitest/config";
import path from "path";

// API integration tests run in Node without provider credentials or network calls.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./tests/isolate-disk.ts"],
    globals: true,
    include: ["tests/integration/**/*.test.ts"],
    env: {
      AVIATIONSTACK_KEY: "",
      FLIGHTAPI_KEY: "",
      STAYAPI_KEY: "",
      HOTELBEDS_KEY: "",
      HOTELBEDS_SECRET: "",
      MAKORPS_KEY: "",
    },
  },
});
