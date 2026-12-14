import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cache, cacheKey } from "./cache";

beforeEach(() => {
  cache.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  cache.clear();
});

describe("cacheKey", () => {
  it("joins the namespace and parts with colons", () => {
    expect(cacheKey("stayapi", "LISBOA", "2027-02-10")).toBe(
      "stayapi:LISBOA:2027-02-10",
    );
  });

  it("is stable for the same inputs and differs for different ones", () => {
    expect(cacheKey("a", "b")).toBe(cacheKey("a", "b"));
    expect(cacheKey("a", "b")).not.toBe(cacheKey("a", "c"));
  });
});

describe("MemoryCache", () => {
  it("returns a stored value before the TTL expires", () => {
    cache.set("k", { total: 100 }, 60);

    vi.advanceTimersByTime(59_000);

    expect(cache.get<{ total: number }>("k")).toEqual({ total: 100 });
  });

  it("returns null once the TTL has passed and drops the entry", () => {
    cache.set("k", "value", 60);

    vi.advanceTimersByTime(60_001);

    expect(cache.get("k")).toBeNull();
    expect(cache.size()).toBe(0);
  });

  it("overwrites an existing key and resets its TTL", () => {
    cache.set("k", "first", 60);
    vi.advanceTimersByTime(50_000);

    cache.set("k", "second", 60);
    vi.advanceTimersByTime(50_000);

    // The second write restarted the 60s window from t=50s.
    expect(cache.get("k")).toBe("second");
  });

  it("treats a zero or negative TTL as expiring at once", () => {
    cache.set("zero", "v", 0);
    cache.set("negative", "v", -10);

    // With fake timers Date.now() is frozen, so the entries are valid at
    // that exact instant; one tick later they are gone.
    vi.advanceTimersByTime(1);

    expect(cache.get("zero")).toBeNull();
    expect(cache.get("negative")).toBeNull();
  });

  it("counts entries and lets a single key be deleted", () => {
    cache.set("a", 1, 60);
    cache.set("b", 2, 60);
    expect(cache.size()).toBe(2);

    cache.delete("a");
    expect(cache.size()).toBe(1);
    expect(cache.get("a")).toBeNull();
    expect(cache.get("b")).toBe(2);
  });

  it("clears everything", () => {
    cache.set("a", 1, 60);
    cache.set("b", 2, 60);
    cache.clear();

    expect(cache.size()).toBe(0);
    expect(cache.get("a")).toBeNull();
  });

  it("evicts the least recently used entry when over the limit", () => {
    // MAX_ENTRIES is 500; fill it, then touch the first key so it is no
    // longer the least recently used, then push one more over the limit.
    for (let i = 0; i < 500; i++) cache.set(`k${i}`, i, 600);
    expect(cache.size()).toBe(500);

    cache.get("k0"); // moves k0 to the back of the insertion order
    cache.set("k500", 500, 600);

    expect(cache.size()).toBe(500);
    expect(cache.get("k0")).toBe(0); // survived: recently used
    expect(cache.get("k1")).toBeNull(); // evicted: least recently used
    expect(cache.get("k500")).toBe(500);
  });

  it("does not evict on a plain overwrite of an existing key", () => {
    for (let i = 0; i < 500; i++) cache.set(`k${i}`, i, 600);
    cache.set("k250", "again", 600); // overwrite, not a new entry

    expect(cache.size()).toBe(500);
    expect(cache.get("k0")).toBe(0);
  });
});
