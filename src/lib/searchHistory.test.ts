import { beforeEach, describe, it, expect, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let tempDir: string;
let addSearchHistory: typeof import("@/lib/searchHistory").addSearchHistory;
let getSearchHistory: typeof import("@/lib/searchHistory").getSearchHistory;
let getPriceTrend: typeof import("@/lib/searchHistory").getPriceTrend;

beforeEach(async () => {
  tempDir = mkdtempSync(join(tmpdir(), "rejse-history-test-"));
  vi.stubEnv("REJSEKOMPAS_HISTORY_FILE", join(tempDir, "history.json"));
  vi.resetModules();
  ({ addSearchHistory, getSearchHistory, getPriceTrend } = await import("@/lib/searchHistory"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

describe("searchHistory", () => {
  it("gemmer og henter søgninger for en destination", () => {
    addSearchHistory({
      destinationId: "phuket",
      destinationLabel: "Phuket, Thailand",
      departureDate: "2026-12-15",
      returnDate: "2026-12-22",
      totalBasisDKK: 15000,
      flightBasisDKKTotal: 8000,
      hotelBasisDKKTotal: 7000,
      fetchedAt: Date.now(),
    });

    const history = getSearchHistory("phuket");
    expect(history.length).toBe(1);
    expect(history[0].destinationId).toBe("phuket");
    expect(history[0].totalBasisDKK).toBe(15000);
  });

  it("returnerer tom liste for destination uden historik", () => {
    const history = getSearchHistory("nonexistent");
    expect(history).toEqual([]);
  });

  it("beregner pris-trend korrekt", () => {
    const now = Date.now();
    addSearchHistory({
      destinationId: "bangkok",
      destinationLabel: "Bangkok, Thailand",
      departureDate: "2026-12-15",
      returnDate: "2026-12-22",
      totalBasisDKK: 10000,
      flightBasisDKKTotal: 5000,
      hotelBasisDKKTotal: 5000,
      fetchedAt: now - 100000,
    });
    addSearchHistory({
      destinationId: "bangkok",
      destinationLabel: "Bangkok, Thailand",
      departureDate: "2026-12-15",
      returnDate: "2026-12-22",
      totalBasisDKK: 12000,
      flightBasisDKKTotal: 6000,
      hotelBasisDKKTotal: 6000,
      fetchedAt: now,
    });

    const trend = getPriceTrend("bangkok");
    expect(trend.firstPrice).toBe(10000);
    expect(trend.lastPrice).toBe(12000);
    expect(trend.change).toBe(2000);
    expect(trend.entries.length).toBe(2);
  });

  it("returnerer null change for destination uden poster", () => {
    const trend = getPriceTrend("empty");
    expect(trend.firstPrice).toBeNull();
    expect(trend.lastPrice).toBeNull();
    expect(trend.change).toBeNull();
    expect(trend.entries).toEqual([]);
  });
});
