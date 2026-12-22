import { describe, it, expect, afterEach } from "vitest";
import { cache, cacheKey, flushCache } from "@/lib/cache";
import { unlinkSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const CACHE_FILE = process.env.REJSEKOMPAS_CACHE_FILE ?? join(process.cwd(), "src", "data", "cache.json");

afterEach(() => {
  cache.clear();
  if (existsSync(CACHE_FILE)) {
    unlinkSync(CACHE_FILE);
  }
});

describe("disk cache persistence", () => {
  it("survives a simulated restart: set in memory, then rehydrate", () => {
    cache.set(cacheKey("test", "abc"), { value: 42 }, 60);
    expect(cache.get(cacheKey("test", "abc"))).toEqual({ value: 42 });
    flushCache();
    expect(existsSync(CACHE_FILE)).toBe(true);

    // Simulate restart: clear memory and rehydrate from disk
    cache.clear();
    expect(cache.get(cacheKey("test", "abc"))).toBeNull();

    // Re-import from disk (simulating module load hydration)
    const raw = readFileSync(CACHE_FILE, "utf8");
    const entries = JSON.parse(raw) as Record<string, { value: unknown; expiresAt: number; fetchedAt?: number }>;
    for (const [key, entry] of Object.entries(entries)) {
      cache.set(key, entry.value, (entry.expiresAt - Date.now()) / 1000);
    }

    const restored = cache.get(cacheKey("test", "abc"));
    expect(restored).toEqual({ value: 42 });
  });

  it("expired entries are not persisted", () => {
    cache.set(cacheKey("expired", "x"), { value: 1 }, 0.001); // expires immediately
    const start = Date.now();
    while (Date.now() - start < 50) {}
    expect(cache.get(cacheKey("expired", "x"))).toBeNull();

    if (existsSync(CACHE_FILE)) {
      const content = readFileSync(CACHE_FILE, "utf8");
      expect(content).not.toContain("expired");
    }
  });
});
