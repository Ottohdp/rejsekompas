import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KtemiaHotelAdapter } from "./ktemia";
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
    hotels: [
      {
        id: "kt_h_001",
        name: "Hotel Lisboa",
        destinationId: "LIS",
        area: "City Center",
        checkInDate: "2027-02-10",
        checkOutDate: "2027-02-17",
        pool: true,
        rating: 8.5,
        reviewCount: 312,
        price: 1200,
        currency: "DKK",
        bookingUrl: "https://example.com/hotel/1",
      },
    ],
  });

  // First call is search, subsequent calls are polling
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK()) // search POST
    .mockResolvedValue(resultsResponse); // results GET

  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels({
    destinationName: "Lisbon",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(fetchMock).toHaveBeenCalledTimes(2);

  // Verify search POST
  const [searchReq, searchOpts] = fetchMock.mock.calls[0];
  expect(new URL(String(searchReq)).pathname).toBe("/hotels/search");
  expect(searchOpts?.method).toBe("POST");
  expect((searchOpts?.headers as Record<string, string>)["X-API-Key"]).toBe("test-fixture");
  const searchBody = JSON.parse(String(searchOpts?.body));
  expect(searchBody.destination).toBe("Lisbon");
  expect(searchBody.country).toBe("DK");

  // Verify results GET
  const [resultsReq, resultsOpts] = fetchMock.mock.calls[1];
  expect(new URL(String(resultsReq)).pathname).toBe("/hotels/search/test-token-123");
  expect((resultsOpts?.headers as Record<string, string>)["X-API-Key"]).toBe("test-fixture");

  // Verify normalized hotel offer
  expect(result.items).toHaveLength(1);
  expect(result.items[0].name).toBe("Hotel Lisboa");
  expect(result.items[0].destinationId).toBe("LIS");
  expect(result.items[0].priceBasisDKKPerRoom).toBe(1200);
  expect(result.items[0].bookingUrl).toBe("https://example.com/hotel/1");
  expect(result.items[0].pool).toBe(true);
  expect(result.items[0].rating).toBe(8.5);
  expect(result.items[0].reviewCount).toBe(312);
  expect(result.adapter).toBe("ktemia");
  expect(result.usedMock).toBe(false);
  expect(result.error).toBeUndefined();
});

it("returns empty items and NO_RESULTS error when API reports no results", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK())
    .mockResolvedValue(jsonResponse({ hotels: [], noResults: true }));

  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels({
    destinationName: "Lisbon",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("NO_RESULTS");
  expect(result.adapter).toBe("ktemia");
});

it("returns error when search fails (non-2xx)", async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels({
    destinationName: "Lisbon",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toContain("Ktemia hotel search HTTP 500");
});

it("returns rate_limited error on 429", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 429, headers: { "retry-after": "60" } }));
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels({
    destinationName: "Lisbon",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toContain("rate_limited");
});

it("returns empty items when no key is configured", async () => {
  (env as { ktemiaKey?: string }).ktemiaKey = undefined;
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels({
    destinationName: "Lisbon",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("no key");
  expect(result.adapter).toBe("ktemia");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("returns empty items when destination name is missing", async () => {
  const result = await new KtemiaHotelAdapter().searchHotels({
    destinationName: "",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("no destination name");
});

it("drops hotels with invalid or missing prices", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK())
    .mockResolvedValue(
      jsonResponse({
        hotels: [
          { id: "1", name: "Valid Hotel", destinationId: "LIS", checkInDate: "2027-02-10", checkOutDate: "2027-02-17", pool: true, rating: 8.0, reviewCount: 100, price: 1000, currency: "DKK", bookingUrl: "https://valid.com" },
          { id: "2", name: "No Price", destinationId: "LIS", checkInDate: "2027-02-10", checkOutDate: "2027-02-17", pool: false, price: null, currency: "DKK", bookingUrl: "https://noprice.com" },
          { id: "3", name: "Negative Price", destinationId: "LIS", checkInDate: "2027-02-10", checkOutDate: "2027-02-17", pool: false, price: -200, currency: "DKK", bookingUrl: "https://negative.com" },
        ],
      })
    );

  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels({
    destinationName: "Lisbon",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  });

  // Only the valid hotel with price 1000 should be included
  expect(result.items).toHaveLength(1);
  expect(result.items[0].name).toBe("Valid Hotel");
  expect(result.items[0].priceBasisDKKPerRoom).toBe(1000);
});

it("uses cache for repeated queries", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(SEARCH_OK())
    .mockResolvedValue(
      jsonResponse({
        hotels: [
          { id: "kt_h_001", name: "Hotel Lisboa", destinationId: "LIS", area: "City Center", checkInDate: "2027-02-10", checkOutDate: "2027-02-17", pool: true, rating: 8.5, reviewCount: 312, price: 1200, currency: "DKK", bookingUrl: "https://example.com/hotel/1" },
        ],
      })
    );

  vi.stubGlobal("fetch", fetchMock);

  const adapter = new KtemiaHotelAdapter();
  const input = {
    destinationName: "Lisbon",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
    destinationId: "LIS",
  };

  await adapter.searchHotels(input); // First call - hits API
  await adapter.searchHotels(input); // Second call - served from cache

  // Only search + one results fetch (cache prevents the second round-trip)
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
