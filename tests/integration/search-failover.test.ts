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
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const { hostname, pathname } = new URL(input);
    if (hostname === "api.ktemia.com") {
      requests.push(pathname);
      if (pathname === "/hotels/locations") return Response.json({ locations: [{ locationId: "25056" }] });
      if (pathname.endsWith("/search")) return Response.json({ searchToken: "fixture" });
      return new Response(null, { status: 429 });
    }
    requests.push(hostname);
    if (hostname === "api.aviationstack.com") throw new Error("offline");
    if (hostname === "api.flightapi.io") return Response.json([{ price: 1250 }]);
    if (hostname.includes("stayapi")) return Response.json({ name: "Fixture", price: 3300 });
    throw new Error("unexpected provider");
  });
  const pending = search("12");
  await vi.advanceTimersByTimeAsync(25000);
  const first = await pending;
  expect.soft(requests.filter(path => path.endsWith("/results"))).toEqual(["/flights/results", "/hotels/results"]);
  expect.soft(first.usedAdapters).toMatchObject({
    flights: "flightapi", hotels: "stayapi", mock: false,
    adaptersAttempted: ["ktemia", "aviationstack", "flightapi"],
    hotelAdaptersAttempted: ["ktemia", "stayapi"],
  });
  expect(first.proposals.length).toBeGreaterThan(0);
  requests.length = 0;
  const retry = search("13");
  await vi.advanceTimersByTimeAsync(25000);
  const second = await retry;
  expect(requests).toEqual(["api.flightapi.io", expect.stringContaining("stayapi")]);
  expect(second.usedAdapters).toMatchObject({
    adaptersAttempted: ["flightapi"], hotelAdaptersAttempted: ["stayapi"],
    flightFailover: [{ outcome: "skipped" }, { outcome: "skipped" }, { outcome: "success" }],
    hotelFailover: [{ outcome: "skipped" }, { outcome: "success" }],
  });
});
