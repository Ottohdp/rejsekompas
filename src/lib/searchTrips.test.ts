import { describe, it, expect, vi, beforeEach } from "vitest";
import { searchTrips } from "./searchTrips";
import { listDestinations, EXTERNAL_DESTINATION_CODES } from "./mockOffers";
import { travelSearchInputSchema } from "./validation";

const baseInput = travelSearchInputSchema.parse({
  lang: "da",
  dateMode: "fixed",
  departureDate: "2027-02-10",
  returnDate: "2027-02-17",
  fromAirportCode: "CPH",
  destinationQuery: "Gran Canaria",
  travelersAdults: 2,
  rooms: 1,
  budgetBasisFlightHotelDKK: 25000,
  travelTypes: ["Strand/sol"],
  wishes: {},
  hotelDirectMatchStrict: true,
});

vi.mock("@/lib/adapters/flight/manager", () => ({
  flightManager: {
    searchFlights: vi.fn(),
  },
}));
vi.mock("@/lib/adapters/hotel/manager", () => ({
  hotelManager: {
    searchHotels: vi.fn(),
  },
}));
vi.mock("@/lib/config", () => ({
  env: { enableExperimentalTravelApis: false },
}));

import { flightManager } from "@/lib/adapters/flight/manager";
import { hotelManager } from "@/lib/adapters/hotel/manager";

beforeEach(() => {
  vi.resetAllMocks();
  (flightManager.searchFlights as ReturnType<typeof vi.fn>).mockResolvedValue({
    items: [],
    source: "mock",
    adapter: "mock",
    usedMock: true,
  });
  (hotelManager.searchHotels as ReturnType<typeof vi.fn>).mockResolvedValue({
    items: [],
    source: "mock",
    adapter: "mock",
    usedMock: true,
  });
});

describe("searchTrips", () => {
  it("returns demo proposals for a fixed destination search", async () => {
    const result = await searchTrips(baseInput);

    expect(result.status).toBe("ok");
    expect(result.proposals.length).toBeGreaterThan(0);
    for (const p of result.proposals) {
      expect(p.flight.departDate).toBe("2027-02-10");
      expect(p.flight.returnDepartDate).toBe("2027-02-17");
      expect(p.hotel.checkInDate).toBe("2027-02-10");
      expect(p.hotel.checkOutDate).toBe("2027-02-17");
      expect(p.totalBasisDKK).toBeLessThanOrEqual(25000);
      expect(p.isDemo).toBe(true);
    }
  });

  it("preserves trip duration in flex mode (±flexDays on both dates)", async () => {
    const flexInput = { ...baseInput, dateMode: "flex" as const, flexDays: 2 };
    const result = await searchTrips(flexInput);

    expect(result.status).toBe("ok");
    expect(result.proposals.length).toBeGreaterThan(0);
    for (const p of result.proposals) {
      expect(p.nights).toBe(7);
      expect(p.hotel.checkOutDate).toBe(p.flight.returnDepartDate);
    }
  });

  it("returns proposals for every matching city on a country query", async () => {
    const countryInput = { ...baseInput, destinationQuery: "Spanien" };
    const result = await searchTrips(countryInput);

    expect(result.status).toBe("ok");
    expect(result.meta.destinationsCount).toBeGreaterThan(1);
    expect(result.proposals.length).toBeGreaterThan(0);
    const destinationIds = new Set(result.proposals.map((p) => p.destinationId));
    expect(destinationIds.size).toBeGreaterThan(1);
  });

  it("returns data_utilgængelig for unknown destination", async () => {
    const unknownInput = { ...baseInput, destinationQuery: "Ikke-eksisterende-sted" };
    const result = await searchTrips(unknownInput);

    expect(result.status).toBe("data_utilgængelig");
    expect(result.proposals).toHaveLength(0);
  });

  it("filters proposals by budget", async () => {
    const tightBudgetInput = { ...baseInput, budgetBasisFlightHotelDKK: 100 };
    const result = await searchTrips(tightBudgetInput);

    expect(result.status).toBe("data_utilgængelig");
    expect(result.proposals).toHaveLength(0);
  });

  it("uses all matching destinations as demo candidates, not just one", async () => {
    const destinations = listDestinations();
    const spainDestinations = destinations.filter(
      (d) => d.countryDa === "Spanien" || d.countryEn === "Spain"
    );
    expect(spainDestinations.length).toBeGreaterThan(1);

    const result = await searchTrips({ ...baseInput, destinationQuery: "Spanien" });
    const proposalDestinationIds = new Set(result.proposals.map((p) => p.destinationId));
    // Should return proposals from more than one Spain destination
    expect(proposalDestinationIds.size).toBeGreaterThan(1);
    expect(result.meta.destinationsCount).toBe(spainDestinations.length);
  });

  it("covers Thailand: seven beach/city destinations with flight codes", async () => {
    const destinations = listDestinations();
    const thai = destinations.filter((d) => d.countryDa === "Thailand");
    expect(thai.map((d) => d.id).sort()).toEqual([
      "bangkok", "chiang_mai", "hua_hin", "koh_samui", "krabi", "pattaya", "phuket",
    ]);
    // Every Thai destination must carry a real IATA code so adapters can price it.
    for (const d of thai) {
      const code = EXTERNAL_DESTINATION_CODES[d.id]?.flight;
      expect(code, d.id).toMatch(/^[A-Z]{3}$/);
    }
    // Tags drive scoring: at least one beach or city tag per destination.
    for (const d of thai) {
      expect(d.tags.some((t) => t === "beach" || t === "city"), d.id).toBe(true);
    }
  });

  it("returns proposals across Thai cities for a country query", async () => {
    const result = await searchTrips({ ...baseInput, destinationQuery: "Thailand" });

    expect(result.status).toBe("ok");
    expect(result.meta.destinationsCount).toBe(7);
    const destinationIds = new Set(result.proposals.map((p) => p.destinationId));
    expect(destinationIds.size).toBeGreaterThan(1);
    // A single-city query must still resolve to that city only.
    const phuket = await searchTrips({ ...baseInput, destinationQuery: "Phuket" });
    expect(phuket.meta.destinationsCount).toBe(1);
    expect(phuket.proposals.every((p) => p.destinationId === "phuket")).toBe(true);
  });
});
