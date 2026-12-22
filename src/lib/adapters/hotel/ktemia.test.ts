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

// --- Real Ktemia response shapes, captured from api.ktemia.com on 2026-12-13 ---
// GET /hotels/locations?query=NAME&country=DK -> { query, locations: [{ locationId, locationType, ... }] }
const LOCATIONS_OK = () =>
  jsonResponse({
    query: "Lisbon",
    locations: [
      {
        locationId: "25056",
        name: "Lisbon, Portugal",
        city: "Lisbon",
        region: "Lisbon District",
        country: "Portugal",
        countryCode: "PT",
        locationType: "city",
        lat: 38.7156389911783,
        lng: -9.13726226073004,
      },
      {
        locationId: "178681",
        name: "Humberto Delgado, Lisbon, Portugal, (LIS)",
        city: "Lisbon",
        country: "Portugal",
        locationType: "airport",
      },
    ],
  });

// POST /hotels/search -> { searchToken, expiresIn }
const SEARCH_OK = () => jsonResponse({ searchToken: "test-token-123", expiresIn: 3600 });

// GET /hotels/results?token=... -> { hotels: [{ id, name, rating, location, amenities, bestOption }] }
// NOTE: bestOption.price.amount is the whole-stay total for ALL rooms/nights; no bookingUrl here.
function hotelResultsBody() {
  return {
    hotels: [
      {
        id: "1071343093",
        name: "Vip Executive Suites Do Marques Hotel",
        propertyType: { code: "hotel", name: "Hotel" },
        stars: 4.0,
        rating: { score: 9.1, label: "Fantastisk", reviewCount: 1386 },
        location: { city: "Lissabon", neighborhood: "Santo António", distance: "1,5 km" },
        amenities: ["Aircondition", "Internet", "Pool", "Wi-fi"],
        bestOption: {
          provider: "Stayforlong",
          price: { amount: 10269, currency: "DKK", formatted: "10.269 kr." },
          totalPrice: { amount: 10269, currency: "DKK", formatted: "10.269 kr." },
          rateType: "bestAvailable",
          instantBooking: true,
        },
        optionCount: 4,
      },
    ],
  };
}

// GET /hotels/details?token=...&resultId=... -> { bookingOptions[] WITH providerUrl }
function hotelDetailsBody() {
  return {
    resultId: "1071343093",
    property: { name: "Vip Executive Suites Do Marques Hotel" },
    bookingOptions: [
      {
        provider: "Hotels.com",
        providerUrl: "https://api.ktemia.com/hotels/book?ref=abc123",
        price: { amount: 10757, currency: "DKK", formatted: "10.757 kr." },
        totalPrice: { amount: 10757, currency: "DKK", formatted: "10.757 kr." },
        rateType: "bestAvailable",
        instantBooking: true,
      },
    ],
  };
}

// Route fetch by URL substring so each endpoint returns its own real shape.
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
function routeFetch(
  routes: Array<[string, () => Response]>,
  fallback: () => Response = () => new Response(null, { status: 404 })
) {
  return vi.fn<FetchLike>(async (input) => {
    const url = String(input);
    for (const [needle, make] of routes) {
      if (url.includes(needle)) return make();
    }
    return fallback();
  });
}

const OK_ROUTES: Array<[string, () => Response]> = [
  ["/hotels/locations", LOCATIONS_OK],
  ["/hotels/search", SEARCH_OK],
  ["/hotels/results", () => jsonResponse(hotelResultsBody())],
  ["/hotels/details", () => jsonResponse(hotelDetailsBody())],
];

const INPUT = {
  destinationName: "Lisbon",
  checkInDate: "2027-02-10",
  checkOutDate: "2027-02-17",
  destinationId: "LIS",
  adults: 3,
  rooms: 2,
};

it("resolves location, searches, polls results, and enriches booking URL from details", async () => {
  const fetchMock = routeFetch(OK_ROUTES);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels(INPUT);

  // Verify locations GET
  const locCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/hotels/locations"))!;
  const locUrl = new URL(String(locCall[0]));
  expect(locUrl.pathname).toBe("/hotels/locations");
  expect(locUrl.searchParams.get("query")).toBe("Lisbon");

  // Verify search POST uses the resolved city locationId and checkin/checkout keys
  const searchCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/hotels/search"))!;
  const searchOpts = searchCall[1] as RequestInit;
  expect((searchOpts.headers as Record<string, string>)["X-API-Key"]).toBe("test-fixture");
  const searchBody = JSON.parse(String(searchOpts.body));
  expect(searchBody.location).toBe("25056");
  expect(searchBody.checkin).toBe("2027-02-10");
  expect(searchBody.checkout).toBe("2027-02-17");
  expect(searchBody.adults).toBe(3);
  expect(searchBody.rooms).toBe(2);
  expect(searchBody.country).toBe("DK");
  expect(searchBody.currency).toBeUndefined();

  // Verify details GET carries token + resultId
  const detailsCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/hotels/details"))!;
  const detailsUrl = new URL(String(detailsCall[0]));
  expect(detailsUrl.searchParams.get("token")).toBe("test-token-123");
  expect(detailsUrl.searchParams.get("resultId")).toBe("1071343093");

  // Verify normalized hotel offer against the real shape.
  // price.amount 10269 is the whole-stay total for 2 rooms -> per-room = 10269 / 2.
  expect(result.items).toHaveLength(1);
  const hotel = result.items[0];
  expect(hotel.name).toBe("Vip Executive Suites Do Marques Hotel");
  expect(hotel.destinationId).toBe("LIS");
  expect(hotel.priceBasisDKKPerRoom).toBe(10269 / 2);
  expect(hotel.pool).toBe(true);
  expect(hotel.rating).toBe(9.1);
  expect(hotel.reviewCount).toBe(1386);
  expect(hotel.areaLabel).toBe("Santo António");
  expect(hotel.bookingUrl).toBe(""); // detail seller/price does not match the observed price
  expect(hotel.quote).toMatchObject({ groupAmountDKK: 10269, adults: 3, rooms: 2, status: "indicative" });
  expect(result.adapter).toBe("ktemia");
  expect(result.usedMock).toBe(false);
  expect(result.error).toBeUndefined();
});

it("returns empty items and NO_RESULTS error when API reports no results", async () => {
  const fetchMock = routeFetch([
    ["/hotels/locations", LOCATIONS_OK],
    ["/hotels/search", SEARCH_OK],
    ["/hotels/results", () => jsonResponse({ hotels: [], noResults: true })],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels(INPUT);

  expect(result.items).toEqual([]);
  expect(result.error).toBe("NO_RESULTS");
  expect(result.adapter).toBe("ktemia");
});

it("returns error when search POST fails (non-2xx)", async () => {
  const fetchMock = routeFetch([
    ["/hotels/locations", LOCATIONS_OK],
    ["/hotels/search", () => new Response(null, { status: 500 })],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels(INPUT);

  expect(result.items).toEqual([]);
  expect(result.error).toContain("Ktemia hotel search HTTP 500");
});

it("returns rate_limited error on 429", async () => {
  const fetchMock = routeFetch([
    ["/hotels/locations", LOCATIONS_OK],
    ["/hotels/search", () => new Response(null, { status: 429, headers: { "retry-after": "60" } })],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels(INPUT);

  expect(result.items).toEqual([]);
  expect(result.error).toContain("rate_limited");
});

it("returns rate_limited when the locations lookup is throttled", async () => {
  const fetchMock = routeFetch([
    ["/hotels/locations", () => new Response(null, { status: 429, headers: { "retry-after": "60" } })],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels(INPUT);

  expect(result.items).toEqual([]);
  expect(result.error).toContain("rate_limited");
});

it("returns empty items when no key is configured", async () => {
  (env as { ktemiaKey?: string }).ktemiaKey = undefined;
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels(INPUT);

  expect(result.items).toEqual([]);
  expect(result.error).toBe("no key");
  expect(result.adapter).toBe("ktemia");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("returns empty items when destination name is missing", async () => {
  const result = await new KtemiaHotelAdapter().searchHotels({
    ...INPUT,
    destinationName: "",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("no destination name");
});

it("drops hotels with invalid or missing prices", async () => {
  const fetchMock = routeFetch([
    ["/hotels/locations", LOCATIONS_OK],
    ["/hotels/search", SEARCH_OK],
    [
      "/hotels/results",
      () =>
        jsonResponse({
          hotels: [
            {
              id: "valid",
              name: "Valid Hotel",
              rating: { score: 8.0, reviewCount: 100 },
              location: { city: "Lissabon", neighborhood: "Centro" },
              amenities: ["Pool"],
              bestOption: { provider: "X", price: { amount: 1000, currency: "DKK" } },
            },
            { id: "no-price", name: "No Price", bestOption: { provider: "X" } },
            {
              id: "negative",
              name: "Negative Price",
              bestOption: { provider: "X", price: { amount: -200, currency: "DKK" } },
            },
          ],
        }),
    ],
    ["/hotels/details", () => jsonResponse(hotelDetailsBody())],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaHotelAdapter().searchHotels(INPUT);

  // Only the valid hotel (amount 1000 over 2 rooms) should survive.
  expect(result.items).toHaveLength(1);
  expect(result.items[0].name).toBe("Valid Hotel");
  expect(result.items[0].priceBasisDKKPerRoom).toBe(1000 / 2);
});

it("uses cache for repeated queries", async () => {
  const fetchMock = routeFetch(OK_ROUTES);
  vi.stubGlobal("fetch", fetchMock);

  const adapter = new KtemiaHotelAdapter();
  await adapter.searchHotels(INPUT); // First call - hits API
  await adapter.searchHotels(INPUT); // Second call - served from cache

  // The locations lookup must happen exactly once; the second call is cache-served.
  const locationCalls = fetchMock.mock.calls.filter(
    (c) => new URL(String(c[0])).pathname === "/hotels/locations"
  );
  expect(locationCalls).toHaveLength(1);
});

it("attaches a link only when result id, seller, rate and amounts match", async () => {
  const details = hotelDetailsBody();
  const best = hotelResultsBody().hotels[0].bestOption;
  details.bookingOptions[0] = { ...details.bookingOptions[0], provider: best.provider, price: best.price, totalPrice: best.totalPrice };
  vi.stubGlobal("fetch", routeFetch([["/hotels/locations", LOCATIONS_OK], ["/hotels/search", SEARCH_OK], ["/hotels/results", () => jsonResponse(hotelResultsBody())], ["/hotels/details", () => jsonResponse(details)]]));
  expect((await new KtemiaHotelAdapter().searchHotels(INPUT)).items[0].bookingUrl).toBe("https://api.ktemia.com/hotels/book?ref=abc123");
});

it("rejects missing currency and explicitly mismatched occupancy or dates", async () => {
  const body = hotelResultsBody();
  const base = body.hotels[0];
  const make = () => jsonResponse({ hotels: [base] });
  vi.stubGlobal("fetch", routeFetch([["/hotels/locations", LOCATIONS_OK], ["/hotels/search", SEARCH_OK], ["/hotels/results", make]]));
  base.bestOption.price.currency = "";
  expect((await new KtemiaHotelAdapter().searchHotels(INPUT)).items).toEqual([]);
  base.bestOption.price.currency = "DKK";
  Object.assign(base, { adults: 1 });
  expect((await new KtemiaHotelAdapter().searchHotels(INPUT)).items).toEqual([]);
  Object.assign(base, { adults: 3, checkout: "2027-02-16" });
  expect((await new KtemiaHotelAdapter().searchHotels(INPUT)).items).toEqual([]);
});
