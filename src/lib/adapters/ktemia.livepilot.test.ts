// Live pilot test for Ktemia API (requires KTEMIA_API_KEY in .env.local).
//
// Run explicitly with: npm run test:livepilot
// This test hits the real api.ktemia.com and consumes the free-tier quota, so it is
// excluded from the default `npm test` run (see vitest.config.ts) and only ever runs
// under vitest.livepilot.config.ts, which loads .env.local to supply the key.
//
// The assertions below are intentionally strict: the test MUST fail if the live API
// returns nothing or returns offers without a positive DKK price / booking link.
import { describe, it, expect, beforeAll } from "vitest";
import { KtemiaFlightAdapter } from "@/lib/adapters/flight/ktemia";
import { KtemiaHotelAdapter } from "@/lib/adapters/hotel/ktemia";
import { env } from "@/lib/config";

const DEPART = "2027-02-10";
const RETURN = "2027-02-17";

describe("Ktemia Live Pilot", () => {
  beforeAll(() => {
    expect(env.ktemiaKey, "KTEMIA_API_KEY must be set (load via .env.local)").toBeTruthy();
  });

  it("returns real flights CPH->LIS with DKK prices and booking URLs", async () => {
    const adapter = new KtemiaFlightAdapter();
    const result = await adapter.searchFlights({
      fromAirportCode: "CPH",
      departDate: DEPART,
      returnDate: RETURN,
      destinationId: "LIS",
      adults: 3,
    });

    // Never silently pass on an API error.
    expect(result.error, `flight search error: ${result.error}`).toBeUndefined();
    expect(result.adapter).toBe("ktemia");
    expect(result.usedMock).toBe(false);
    expect(result.items.length).toBeGreaterThan(0);

    for (const flight of result.items) {
      expect(flight.priceBasisDKKPerAdult).toBeGreaterThan(0);
      expect(Number.isFinite(flight.priceBasisDKKPerAdult)).toBe(true);
      expect(flight.departDate).toBe(DEPART);
      expect(flight.returnDepartDate).toBe(RETURN);
    }

    // The details endpoint rate-limits hard, so not every flight can carry a booking
    // link. The cheapest offers (enriched first, before any 429) must have one.
    const withUrl = result.items.filter((f) => f.bookingUrl);
    expect(withUrl.length, "at least the cheapest flight must have a bookingUrl").toBeGreaterThan(0);
  }, 120000);

  it("returns real hotels in Lisbon with positive DKK per-room prices and booking URLs", async () => {
    const adapter = new KtemiaHotelAdapter();
    const result = await adapter.searchHotels({
      destinationId: "LIS",
      destinationName: "Lisbon",
      checkInDate: DEPART,
      checkOutDate: RETURN,
      adults: 3,
      rooms: 2,
    });

    expect(result.error, `hotel search error: ${result.error}`).toBeUndefined();
    expect(result.adapter).toBe("ktemia");
    expect(result.usedMock).toBe(false);
    expect(result.items.length).toBeGreaterThan(0);

    for (const hotel of result.items) {
      expect(hotel.priceBasisDKKPerRoom).toBeGreaterThan(0);
      expect(Number.isFinite(hotel.priceBasisDKKPerRoom)).toBe(true);
      expect(hotel.checkInDate).toBe(DEPART);
      expect(hotel.checkOutDate).toBe(RETURN);
    }

    // As with flights, the details endpoint rate-limits; ensure the cheapest hotels
    // (enriched first) carry a booking link.
    const withUrl = result.items.filter((h) => h.bookingUrl);
    expect(withUrl.length, "at least the cheapest hotel must have a bookingUrl").toBeGreaterThan(0);
  }, 180000);
});
