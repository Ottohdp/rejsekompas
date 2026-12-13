// In-memory TTL cache with LRU eviction to respect API rate limits.
// Keys are namespaced per adapter to avoid collisions.
// When the store exceeds MAX_ENTRIES, the least recently used entry is evicted.

export type CacheEntry<T> = {
  value: T;
  expiresAt: number;
  fetchedAt?: number; // timestamp when value was fetched from source
};

const MAX_ENTRIES = 500;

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
}

export const cache = new MemoryCache();

export function cacheKey(namespace: string, ...parts: string[]): string {
  return [namespace, ...parts].join(":");
}
