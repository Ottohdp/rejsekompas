vi.mock("@/lib/weather", () => ({ getDestinationWeather: async () => null }));
vi.mock("@/lib/searchHistory", () => ({ addSearchHistory: vi.fn() }));
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const input = {
  destinationQuery: "gran canaria",
  dateMode: "fixed",
  departureDate: "2030-07-12",
  returnDate: "2030-07-19",
  fromAirportCode: "CPH",
  travelTypes: ["Strand/sol"],
  travelersAdults: 3,
  rooms: 2,
  budgetBasisFlightHotelDKK: 25000,
  wishes: { pool: true },
  lang: "da",
};

let POST: typeof import("../../src/app/api/search/route")["POST"];
const providerFetch = vi.fn(async () => new Response(null, { status: 503 }));

beforeAll(async () => {
  // Simulate older .env.local keys without allowing tests to make real requests.
  vi.stubEnv("AVIATIONSTACK_KEY", "integration-fixture");
  vi.stubEnv("MAKORPS_KEY", "integration-fixture");
  vi.stubEnv("ENABLE_EXPERIMENTAL_TRAVEL_APIS", "false");
  vi.stubEnv("ENABLE_SCRAPING", "true");
  vi.stubGlobal("fetch", providerFetch);
  ({ POST } = await import("../../src/app/api/search/route"));
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

beforeEach(() => providerFetch.mockClear());

function search(overrides = {}) {
  return POST(new NextRequest("http://localhost/api/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...input, ...overrides }),
  }));
}

it("does not contact any provider by default, even with legacy keys or the scraper flag", async () => {
  const response = await search();
  expect(response.status).toBe(200);
  const { usedAdapters } = await response.json();
  expect(providerFetch).not.toHaveBeenCalled();
  expect(usedAdapters).toMatchObject({ flights: "mock", hotels: "mock", scraping: false, mock: true });
});

it("keeps valid demo proposals with the requested dates and budget", async () => {
  const response = await search();
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.status).toBe("ok");
  expect(result.proposals.length).toBeGreaterThan(0);
  for (const proposal of result.proposals) {
    expect(proposal.isDemo).toBe(true);
    expect(proposal.flight.departDate).toBe(input.departureDate);
    expect(proposal.flight.returnDepartDate).toBe(input.returnDate);
    expect(proposal.hotel.checkInDate).toBe(proposal.flight.arriveDate);
    expect(proposal.hotel.checkOutDate).toBe(proposal.flight.returnDepartDate);
    expect(proposal.nights).toBe(7);
    expect(proposal.totalBasisDKK).toBeGreaterThan(0);
    expect(proposal.totalBasisDKK).toBeLessThanOrEqual(input.budgetBasisFlightHotelDKK);
  }
});

it.each([
  { destinationQuery: "Spanien" },
  { destinationQuery: "Portugal" },
  { destinationQuery: "Lissa" },
  { destinationQuery: "" },
  { destinationQuery: "Ukendt sted" },
  { destinationQuery: "Spanien", destinationId: "lisbon" },
  { dateMode: "flex", flexDays: 2 },
])("does not dispatch broad or flexible searches to adapters even when opted in: %j", async (overrides) => {
  const { env } = await import("../../src/lib/config");
  const { flightManager } = await import("../../src/lib/adapters/flight/manager");
  const { hotelManager } = await import("../../src/lib/adapters/hotel/manager");
  const searchFlights = vi.spyOn(flightManager, "searchFlights");
  const searchHotels = vi.spyOn(hotelManager, "searchHotels");
  env.enableExperimentalTravelApis = true;
  try {
    expect((await search(overrides)).status).toBe(200);
    expect.soft(searchFlights.mock.calls.length, "flight adapter dispatches").toBe(0);
    expect.soft(searchHotels.mock.calls.length, "hotel adapter dispatches").toBe(0);
    expect.soft(providerFetch.mock.calls.length, "provider fetch calls").toBe(0);
  } finally {
    env.enableExperimentalTravelApis = false;
    searchFlights.mockRestore();
    searchHotels.mockRestore();
  }
});

it.each([
  { destinationQuery: "  LiSSaBon  " },
  { destinationQuery: "  LiSBon  ", lang: "en" },
  { destinationQuery: "", destinationId: "lisbon" },
  { destinationQuery: "Portugal", destinationId: "lisbon" },
])("dispatches fixed searches with an exact name or resolved selection when opted in: %j", async (overrides) => {
  const { env } = await import("../../src/lib/config");
  const { flightManager } = await import("../../src/lib/adapters/flight/manager");
  const { hotelManager } = await import("../../src/lib/adapters/hotel/manager");
  const empty = { items: [], source: "mock" as const, adapter: "mock", usedMock: true };
  const searchFlights = vi.spyOn(flightManager, "searchFlights").mockResolvedValue(empty);
  const searchHotels = vi.spyOn(hotelManager, "searchHotels").mockResolvedValue(empty);
  env.enableExperimentalTravelApis = true;
  try {
    expect((await search(overrides)).status).toBe(200);
    expect(searchFlights).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ destinationId: "lisbon" }));
    expect(searchHotels).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ destinationName: "Lisbon" }));
    expect(providerFetch).not.toHaveBeenCalled();
  } finally {
    env.enableExperimentalTravelApis = false;
    searchFlights.mockRestore();
    searchHotels.mockRestore();
  }
});

it("does not relabel offers from another island when searching Tenerife", async () => {
  const response = await search({ destinationQuery: "Tenerife" });
  const result = await response.json();
  expect(result.status).toBe("ok");
  expect(result.proposals.length).toBeGreaterThan(0);
  for (const p of result.proposals) {
    expect(p.destinationId).toBe("tenerife");
    expect(p.flight.id).toMatch(/^f_tenerife_/);
    expect(p.hotel.id).toMatch(/^h_tenerife_/);
  }
});

it("retains every matching city as a candidate for a country query", async () => {
  const response = await search({ destinationQuery: "Spanien" });
  const result = await response.json();
  expect(result.status).toBe("ok");
  expect(result.meta.destinationsCount).toBe(3);
  for (const p of result.proposals) {
    expect(p.flight.id).toContain(`_${p.destinationId}_`);
    expect(p.hotel.id).toContain(`_${p.destinationId}_`);
  }
});

it("preserves the duration when searching flexible dates", async () => {
  const response = await search({ dateMode: "flex", flexDays: 2 });
  const result = await response.json();
  expect(result.status).toBe("ok");
  expect(result.proposals.length).toBeGreaterThan(0);
  for (const p of result.proposals) {
    expect(p.flight.departDate).toMatch(/^2030-07-(10|11|12|13|14)$/);
    expect(p.nights).toBe(7);
    expect(p.hotel.checkOutDate).toBe(p.flight.returnDepartDate);
  }
  expect(providerFetch).not.toHaveBeenCalled();
});

it("treats a checked direct-flight wish as mandatory only when requested", async () => {
  const preferences = { destinationQuery: "Tenerife", wishes: { directFlight: true } };
  const preferred = await search(preferences);
  expect(await preferred.json()).toMatchObject({ status: "ok" });
  const required = await search({ ...preferences, requireWishes: true });
  expect(await required.json()).toMatchObject({ status: "data_utilgængelig", proposals: [] });
});

it("returns only proposals satisfying every mandatory wish", async () => {
  const response = await search({ requireWishes: true, wishes: { pool: true, directFlight: true, nearBeach: true } });
  const result = await response.json();
  expect(result.status).toBe("ok");
  expect(result.proposals.length).toBeGreaterThan(0);
  for (const p of result.proposals) {
    expect(p.flight.direct).toBe(true);
    expect(p.hotel.pool).toBe(true);
    expect(p.hotel.beachDistanceKm).toBeLessThanOrEqual(0.8);
  }
});

it("returns a distinct empty state for an unknown destination", async () => {
  const response = await search({ destinationQuery: "Ukendt sted" });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ status: "data_utilgængelig", proposals: [] });
});

it.each([
  [{ departureDate: "2030-02-30" }, /gyldig afrejsedato/i],
  [{ returnDate: "2030-07-12" }, /returdatoen skal være efter/i],
  [{ returnDate: "2030-07-11" }, /returdatoen skal være efter/i],
  [{ dateMode: "flex", flexDays: 31 }, /højst 30 fleksible dage/i],
  [{ fromAirportCode: "12" }, /lufthavnskode på tre bogstaver/i],
] as const)("rejects invalid search inputs before looking up offers: %j", async (overrides, message) => {
  const response = await search(overrides);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ status: "error", error: expect.stringMatching(message) });
  expect(providerFetch).not.toHaveBeenCalled();
});

it("returns a safe client error for malformed JSON", async () => {
  const response = await POST(new NextRequest("http://localhost/api/search", { method: "POST", body: "{" }));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ status: "error" });
});

it("rejects invalid party size before calling any provider", async () => {
  const response = await search({ travelersAdults: 0 });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ status: "error" });
  expect(providerFetch).not.toHaveBeenCalled();
});
