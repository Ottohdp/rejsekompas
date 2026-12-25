import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";

const port = process.env.APISH_E2E_PORT ?? "3147";
if (!/^\d{1,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
  throw new Error("APISH_E2E_PORT must be an unprivileged TCP port");
}
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "apish-pilot.ts",
  workers: 1,
  use: { ...devices["Desktop Chrome"], baseURL: origin },
  webServer: {
    command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
    url: origin,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      APISH_PILOT: "true",
      APISH_KEY: "e2e-only-fixture-key",
      NODE_OPTIONS: `--require=${JSON.stringify(resolve("e2e/apish-fetch-fixture.cjs"))}`,
    },
  },
});
