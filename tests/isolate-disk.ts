import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

// A fresh directory per worker/file prevents tests overwriting user search/cache files.
const dir = mkdtempSync(join(tmpdir(), "rejsekompas-test-"));
process.env.REJSEKOMPAS_CACHE_FILE = join(dir, "cache.json");
process.env.REJSEKOMPAS_HISTORY_FILE = join(dir, "history.json");
afterAll(() => rmSync(dir, { recursive: true, force: true }));
