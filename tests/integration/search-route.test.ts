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
  // Reproduce an existing installation with the experimental scraper flag on.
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

it("does not contact the unverified Trip.com scraper even with a legacy flag", async () => {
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

it("returns a distinct empty state for an unknown destination", async () => {
  const response = await search({ destinationQuery: "Ukendt sted" });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ status: "data_utilgængelig", proposals: [] });
});

it("rejects invalid party size before calling any provider", async () => {
  const response = await search({ travelersAdults: 0 });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ status: "error" });
  expect(providerFetch).not.toHaveBeenCalled();
});
