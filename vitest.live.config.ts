import { defineConfig } from "vitest/config";
import path from "path";

// Live verification against the real booking engines (Octorate + sunset
// platform). Runs in Node with native fetch and hits the network, so it is
// excluded from `npm test`. Use `npm run test:live`.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["src/lib/*.live.test.ts"],
  },
});
