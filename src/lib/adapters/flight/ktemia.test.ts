import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KtemiaFlightAdapter } from "./ktemia";
import { env } from "@/lib/config";
import { cache } from "@/lib/cache";

vi.mock("@/lib/config", () => ({ env: { ktemiaKey: "test-fixture", cacheTtlSeconds: 300 } }));
beforeEach(() => {
  cache.clear();
  (env as { ktemiaKey?: string }).ktemiaKey = "test-fixture";
});
afterEach(() => vi.unstubAllGlobals());

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SEARCH_OK = () => jsonResponse({ searchToken: "test-token-123" });

it("sends search request with X-API-Key header and polls for results", async () => {
  const resultsResponse = jsonResponse({
    flights: [
      {
        id: "kt_001",
        airline: "SAS",
        origin: "CPH",
        destination: "LIS",
        departureDate: "2027-02-10",
        arrivalDate: "2027-02-10",
        returnDate: "2027-02-17",
        returnArrivalDate: "2027-02-17",
        direct: true,
        price: 1500,
        currency: "DKK",
        bookingUrl: "https://example.com/booking/1",
      },
    ],
  });

  // First call is search, subsequent calls are polling
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK()) // search POST
    .mockResolvedValue(resultsResponse); // results GET

  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(fetchMock).toHaveBeenCalledTimes(2);

  // Verify search POST
  const [searchReq, searchOpts] = fetchMock.mock.calls[0];
  expect(new URL(String(searchReq)).pathname).toBe("/flights/search");
  expect(searchOpts?.method).toBe("POST");
  expect((searchOpts?.headers as Record<string, string>)["X-API-Key"]).toBe("test-fixture");
  const searchBody = JSON.parse(String(searchOpts?.body));
  expect(searchBody.origin).toBe("CPH");
  expect(searchBody.destination).toBe("LIS");
  expect(searchBody.country).toBe("DK");

  // Verify results GET
  const [resultsReq, resultsOpts] = fetchMock.mock.calls[1];
  expect(new URL(String(resultsReq)).pathname).toBe("/flights/search/test-token-123");
  expect((resultsOpts?.headers as Record<string, string>)["X-API-Key"]).toBe("test-fixture");

  // Verify normalized flight offer
  expect(result.items).toHaveLength(1);
  expect(result.items[0].airline).toBe("SAS");
  expect(result.items[0].departAirportCode).toBe("CPH");
  expect(result.items[0].priceBasisDKKPerAdult).toBe(1500);
  expect(result.items[0].bookingUrl).toBe("https://example.com/booking/1");
  expect(result.adapter).toBe("ktemia");
  expect(result.usedMock).toBe(false);
  expect(result.error).toBeUndefined();
});

it("returns empty items and NO_RESULTS error when API reports no results", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK())
    .mockResolvedValue(jsonResponse({ flights: [], noResults: true }));

  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("NO_RESULTS");
  expect(result.adapter).toBe("ktemia");
});

it("returns error when search fails (non-2xx)", async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toContain("Ktemia search HTTP 500");
});

it("returns rate_limited error on 429", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 429, headers: { "retry-after": "60" } }));
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toContain("rate_limited");
});

it("returns empty items when no key is configured", async () => {
  (env as { ktemiaKey?: string }).ktemiaKey = undefined;
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("no key");
  expect(result.adapter).toBe("ktemia");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("returns empty items when destination airport code is missing", async () => {
  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: null,
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("missing airport codes");
});

it("drops flights with invalid or missing prices", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK())
    .mockResolvedValue(
      jsonResponse({
        flights: [
          { id: "1", airline: "Valid", origin: "CPH", destination: "LIS", departureDate: "2027-02-10", arrivalDate: "2027-02-10", returnDate: "2027-02-17", returnArrivalDate: "2027-02-17", direct: true, price: 1000, currency: "DKK", bookingUrl: "https://valid.com" },
          { id: "2", airline: "NoPrice", origin: "CPH", destination: "LIS", departureDate: "2027-02-10", arrivalDate: "2027-02-10", returnDate: "2027-02-17", returnArrivalDate: "2027-02-17", direct: true, price: null, currency: "DKK", bookingUrl: "https://noprice.com" },
          { id: "3", airline: "NegativePrice", origin: "CPH", destination: "LIS", departureDate: "2027-02-10", arrivalDate: "2027-02-10", returnDate: "2027-02-17", returnArrivalDate: "2027-02-17", direct: true, price: -100, currency: "DKK", bookingUrl: "https://negative.com" },
        ],
      })
    );

  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
  });

  // Only the valid flight with price 1000 should be included
  expect(result.items).toHaveLength(1);
  expect(result.items[0].airline).toBe("Valid");
  expect(result.items[0].priceBasisDKKPerAdult).toBe(1000);
});

it("uses cache for repeated queries", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK())
    .mockResolvedValue(
      jsonResponse({
        flights: [
          { id: "kt_001", airline: "SAS", origin: "CPH", destination: "LIS", departureDate: "2027-02-10", arrivalDate: "2027-02-10", returnDate: "2027-02-17", returnArrivalDate: "2027-02-17", direct: true, price: 1500, currency: "DKK", bookingUrl: "https://example.com/booking/1" },
        ],
      })
    );

  vi.stubGlobal("fetch", fetchMock);

  const adapter = new KtemiaFlightAdapter();
  const input = {
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
  };

  await adapter.searchFlights(input); // First call - hits API
  await adapter.searchFlights(input); // Second call - served from cache

  // Only search + one results fetch (cache prevents the second round-trip)
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
