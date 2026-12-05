// Integration test: hits the local Trip.com scraper service (localhost:8000)
// and the real adapter chain. Run with `npm run test:integration`
// (see vitest.integration.config.ts, which sets ENABLE_SCRAPING=true).

import type { TravelSearchInput } from "../../src/lib/types";
import { searchTrips } from "../../src/lib/searchTrips";

const TIMEOUT = 120_000; // 2 min for the full scraping pipeline

describe("E2E search with Trip.com scraping (integration)", () => {
  let result: Awaited<ReturnType<typeof searchTrips>>;

  beforeAll(async () => {
    const input: TravelSearchInput = {
      destinationQuery: "gran canaria",
      destinationId: "gran_canaria",
      dateMode: "fixed",
      departureDate: "2026-12-06",
      returnDate: "2026-12-13",
      fromAirportCode: "CPH",
      travelTypes: ["Strand/sol"],
      travelersAdults: 2,
      rooms: 1,
      budgetBasisFlightHotelDKK: 10000,
      wishes: { pool: true, nearBeach: false, directFlight: false },
      hotelDirectMatchStrict: true,
      lang: "da",
    };

    result = await searchTrips(input);
  }, TIMEOUT);

  it("returns OK status", () => {
    expect(result.status).toBe("ok");
  });

  it("returns at least 1 proposal", () => {
    expect(result.proposals.length).toBeGreaterThan(0);
  });

  it("uses scraping adapters (not mock)", () => {
    expect(result.usedAdapters.scraping).toBe(true);
    expect(result.usedAdapters.mock).toBe(false);
    expect(result.usedAdapters.flights).toBe("headless-flight-scraper");
    expect(result.usedAdapters.hotels).toBe("trip-com-hotel-scraper");
  });

  it("each proposal has valid flight + hotel + price + provider links", () => {
    for (const p of result.proposals) {
      expect(p.flight.airline).toBeTruthy();
      expect(p.flight.priceBasisDKKPerAdult).toBeGreaterThan(0);
      expect(p.flight.bookingUrl).toMatch(/^https:\/\//);
      expect(p.hotel.name).toBeTruthy();
      expect(p.hotel.rating).toBeGreaterThan(0);
      expect(p.hotel.priceBasisDKKPerRoom).toBeGreaterThan(0);
      expect(p.hotel.bookingUrl).toMatch(/^https:\/\//);
      expect(p.totalBasisDKK).toBeGreaterThan(0);
      expect(p.explanation).toBeTruthy();
      expect(p.isDemo).toBe(false);
    }
  });

  it("cheapest proposal stays within budget", () => {
    const cheapest = Math.min(...result.proposals.map((p) => p.totalBasisDKK));
    expect(cheapest).toBeLessThanOrEqual(10000);
  });

  it("nights = 7 for this date range", () => {
    expect(result.proposals[0].nights).toBe(7);
  });
});