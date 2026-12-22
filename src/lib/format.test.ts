import { describe, it, expect } from "vitest";
import { formatClockTimeDa, isPriceStale, PRICE_STALE_MS } from "./format";

describe("format", () => {
  describe("formatClockTimeDa", () => {
    it("formats timestamp as HH:MM in Danish locale", () => {
      const timestamp = new Date("2025-01-15T14:30:00").getTime();
      const result = formatClockTimeDa(timestamp);
      expect(result).toBe("14:30");
    });

    it("formats midnight correctly", () => {
      const timestamp = new Date("2025-01-15T00:00:00").getTime();
      const result = formatClockTimeDa(timestamp);
      expect(result).toBe("00:00");
    });
  });

  describe("isPriceStale", () => {
    const now = 1700000000000; // Fixed reference time

    it("returns true when fetchedAt is undefined", () => {
      expect(isPriceStale(undefined, now)).toBe(true);
    });

    it("returns true when fetchedAt is null", () => {
      expect(isPriceStale(null, now)).toBe(true);
    });

    it("returns true when fetchedAt is NaN", () => {
      expect(isPriceStale(NaN, now)).toBe(true);
    });

    it("returns true for a future timestamp", () => {
      expect(isPriceStale(now + 1000, now)).toBe(true);
    });

    it("returns false when price is recent", () => {
      const recentTimestamp = now - (PRICE_STALE_MS - 1000); // 1 second before stale
      expect(isPriceStale(recentTimestamp, now)).toBe(false);
    });

    it("returns true when price is exactly stale", () => {
      const staleTimestamp = now - PRICE_STALE_MS; // exactly at threshold
      expect(isPriceStale(staleTimestamp, now)).toBe(true);
    });

    it("returns true when price is very old", () => {
      const oldTimestamp = now - (PRICE_STALE_MS * 2);
      expect(isPriceStale(oldTimestamp, now)).toBe(true);
    });

    it("respects custom stale threshold", () => {
      const customThresholdMs = 10000; // 10 seconds
      const recentTimestamp = now - 5000; // 5 seconds ago
      const staleTimestamp = now - 15000; // 15 seconds ago

      expect(isPriceStale(recentTimestamp, now, customThresholdMs)).toBe(false);
      expect(isPriceStale(staleTimestamp, now, customThresholdMs)).toBe(true);
    });
  });
});