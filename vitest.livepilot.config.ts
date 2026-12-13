import { defineConfig } from "vitest/config";
import path from "path";
import fs from "node:fs";

// Load .env.local so the live pilot test gets the real KTEMIA_API_KEY.
// No extra dependency: parse KEY=VALUE lines ourselves.
function loadEnvLocal(): Record<string, string> {
  const envPath = path.resolve(__dirname, ".env.local");
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

const localEnv = loadEnvLocal();
const ktemiaKey = localEnv.KTEMIA_API_KEY ?? "";
if (ktemiaKey) {
  process.env.KTEMIA_API_KEY = ktemiaKey;
}

// Live pilot runs in Node (native fetch), only the livepilot test file.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["src/lib/adapters/ktemia.livepilot.test.ts"],
    env: {
      KTEMIA_API_KEY: ktemiaKey,
    },
  },
});
