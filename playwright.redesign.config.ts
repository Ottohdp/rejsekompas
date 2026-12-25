import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "redesign-offline.test.ts",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:31987", browserName: "chromium" },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 31987",
    url: "http://127.0.0.1:31987", timeout: 90000, reuseExistingServer: false,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
