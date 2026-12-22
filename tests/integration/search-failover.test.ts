vi.mock("@/lib/weather", () => ({ getDestinationWeather: async () => null }));
vi.mock("@/lib/searchHistory", () => ({ addSearchHistory: vi.fn() }));
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../src/app/api/search/route";

// Exercise the real handler and provider clients without using credentials or quota.
vi.mock("@/lib/config", () => ({ env: {
  enableExperimentalTravelApis: true, cacheTtlSeconds: 300, fallbackCooldownSeconds: 900,
  ktemiaKey: "fixture", aviationStackKey: "fixture", flightApiKey: "fixture",
  stayApiKey: "fixture", makcorpsKey: "fixture",
} }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function search(day: string) {
  const response = await POST(new NextRequest("http://localhost/api/search", {
    method: "POST",
    body: JSON.stringify({
      destinationQuery: "Lisbon", dateMode: "fixed", departureDate: `2030-07-${day}`,
      returnDate: "2030-07-19", fromAirportCode: "CPH", travelTypes: ["Strand/sol"],
      travelersAdults: 2, rooms: 1, budgetBasisFlightHotelDKK: 25000, wishes: {}, lang: "da",
    }),
  }));
  expect(response.status).toBe(200);
  return response.json();
}

it("switches on failed result lookups, stops on usable prices and skips unavailable providers next time", async () => {
  vi.useFakeTimers();
  const requests: string[] = [];
  let hotelPrice = 3300;
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const { hostname, pathname } = new URL(input);
    if (hostname === "api.ktemia.com") {
      requests.push(pathname);
      if (pathname === "/hotels/locations") return Response.json({ locations: [{ locationId: "25056" }] });
      if (pathname.endsWith("/search")) return Response.json({ searchToken: "fixture" });
      return new Response(null, { status: 429 });
    }
    requests.push(hostname);
    if (hostname === "api.flightapi.io") return Response.json([{ price: 1250 }]);
    if (hostname === "api.makcorps.com" && pathname === "/mapping") {
      return Response.json([{ type: "GEO", document_id: "25056" }]);
    }
    if (hostname === "api.makcorps.com" && pathname === "/city") {
      return Response.json([{ name: "Fixture", price: hotelPrice }]);
    }
    throw new Error("unexpected provider");
  });
  const pending = search("12");
  await vi.advanceTimersByTimeAsync(25000);
  const first = await pending;
  expect.soft(requests.filter(path => path.endsWith("/results"))).toEqual(["/flights/results", "/hotels/results"]);
  expect.soft(first.usedAdapters).toMatchObject({
    flights: "flightapi", hotels: "makcorps", mock: true,
    adaptersAttempted: ["ktemia", "google-flights", "aviationstack", "flightapi"],
    hotelAdaptersAttempted: ["ktemia", "stayapi", "makcorps"],
  });
  expect(requests).not.toContain("api.aviationstack.com");
  expect(requests.some(host => host.includes("stayapi"))).toBe(false);
  expect(first.proposals.length).toBeGreaterThan(0);
  expect(first.proposals.every((p: import("../../src/lib/types").TripProposal) => p.isDemo && p.priceStatus === "demo" && p.hotel.name !== "Fixture")).toBe(true);
  requests.length = 0;
  const retry = search("13");
  await vi.advanceTimersByTimeAsync(25000);
  const second = await retry;
  expect(requests).toEqual(["api.flightapi.io", "api.makcorps.com"]);
  expect(second.usedAdapters).toMatchObject({
    adaptersAttempted: ["aviationstack", "flightapi"], hotelAdaptersAttempted: ["stayapi", "makcorps"],
    flightFailover: [{ adapter: "ktemia", outcome: "skipped" }, { adapter: "google-flights", outcome: "skipped" }, { adapter: "aviationstack", outcome: "empty" }, { adapter: "flightapi", outcome: "success" }],
    hotelFailover: [{ outcome: "skipped" }, { outcome: "empty" }, { outcome: "success" }],
  });

  // A real flight combined with a demo hotel must never become bookable.
  hotelPrice = 0;
  const mixed = await search("14");
  expect(mixed.usedAdapters).toMatchObject({ flights: "flightapi", hotels: "mock" });
  expect(mixed.proposals.length).toBeGreaterThan(0);
  for (const proposal of mixed.proposals) expect(proposal.isDemo).toBe(true);
});
