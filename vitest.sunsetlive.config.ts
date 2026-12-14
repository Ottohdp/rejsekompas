import { defineConfig } from "vitest/config";
import path from "path";

// Live verification against the real sunset hotel platform. Runs in Node with
// native fetch and hits the network, so it is excluded from `npm test`.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["src/lib/sunsetHotels.live.test.ts"],
  },
});
