// In-memory TTL cache with LRU eviction to respect API rate limits.
// Keys are namespaced per adapter to avoid collisions.
// When the store exceeds MAX_ENTRIES, the least recently used entry is evicted.
//
// Persistence: entries are also written to disk (src/data/cache.json) so the
// cache survives server restarts. On module load the disk cache is hydrated
// into memory; expired entries are dropped at hydration time and on every get.

export type CacheEntry<T> = {
  value: T;
  expiresAt: number;
  fetchedAt?: number; // timestamp when value was fetched from source
};

const MAX_ENTRIES = 500;

const CACHE_FILE = process.env.REJSEKOMPAS_CACHE_FILE ?? join(process.cwd(), "src", "data", "cache.json");

class MemoryCache {
  private store = new Map<string, CacheEntry<unknown>>();

  private evictIfOverLimit(): void {
    while (this.store.size > MAX_ENTRIES) {
      const firstKey = this.store.keys().next().value;
      if (firstKey !== undefined) {
        this.store.delete(firstKey);
      }
    }
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    // Mark as recently used by re-inserting (Map preserves insertion order)
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set<T>(key: string, value: T, ttlSeconds: number): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    this.evictIfOverLimit();
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }

  /** Export all non-expired entries for disk persistence. */
  exportAll(): Record<string, CacheEntry<unknown>> {
    const now = Date.now();
    const out: Record<string, CacheEntry<unknown>> = {};
    this.store.forEach((entry, key) => {
      if (now <= entry.expiresAt) {
        out[key] = entry;
      }
    });
    return out;
  }

  /** Import entries from disk, dropping expired ones. */
  importAll(entries: Record<string, CacheEntry<unknown>>): void {
    const now = Date.now();
    for (const [key, entry] of Object.entries(entries)) {
      if (now <= entry.expiresAt) {
        this.store.set(key, entry as CacheEntry<unknown>);
      }
    }
    this.evictIfOverLimit();
  }
}

export const cache = new MemoryCache();

// ---------- Disk persistence ----------

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

let dirty = false;
let flushTimer: NodeJS.Timeout | null = null;

function ensureCacheDir(): void {
  const dir = dirname(CACHE_FILE);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

function persistToDisk(): void {
  try {
    ensureCacheDir();
    const data = JSON.stringify(cache.exportAll(), null, 2);
    writeFileSync(CACHE_FILE, data, "utf8");
    dirty = false;
  } catch {
    // Best effort; if disk write fails, memory cache still works.
  }
}

/** Force an immediate disk write (mainly for tests). */
export function flushCache(): void {
  if (dirty) persistToDisk();
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    if (dirty) persistToDisk();
  }, 2000);
}

function hydrateFromDisk(): void {
  if (!existsSync(CACHE_FILE)) return;
  try {
    const raw = readFileSync(CACHE_FILE, "utf8");
    const entries = JSON.parse(raw) as Record<string, CacheEntry<unknown>>;
    cache.importAll(entries);
  } catch {
    // Ignore corrupt cache file; start fresh.
  }
}

hydrateFromDisk();

// Wrap set/delete/clear to also mark dirty and schedule disk flush.
const originalSet = cache.set.bind(cache);
const originalDelete = cache.delete.bind(cache);
const originalClear = cache.clear.bind(cache);

(cache as MemoryCache & { set: typeof cache.set; delete: typeof cache.delete; clear: typeof cache.clear }).set = <T>(key: string, value: T, ttlSeconds: number): void => {
  originalSet(key, value, ttlSeconds);
  dirty = true;
  scheduleFlush();
};

(cache as MemoryCache & { set: typeof cache.set; delete: typeof cache.delete; clear: typeof cache.clear }).delete = (key: string): void => {
  originalDelete(key);
  dirty = true;
  scheduleFlush();
};

(cache as MemoryCache & { set: typeof cache.set; delete: typeof cache.delete; clear: typeof cache.clear }).clear = (): void => {
  originalClear();
  dirty = true;
  scheduleFlush();
};

export function cacheKey(namespace: string, ...parts: string[]): string {
  return [namespace, ...parts].join(":");
}
