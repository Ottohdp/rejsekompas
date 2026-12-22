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

// --- Real Ktemia response shapes, captured from api.ktemia.com on 2026-12-13 ---
// POST /flights/search -> { searchToken, expiresIn }
const SEARCH_OK = () => jsonResponse({ searchToken: "test-token-123", expiresIn: 3600 });

// GET /flights/results?token=... -> { flights: [{ id, legs[], bookingOptions[] }] }
// NOTE: bookingOptions on the RESULTS payload carry prices but NO providerUrl.
function flightResultsBody() {
  return {
    flights: [
      {
        id: "3868b33a161d690c532847a5d9fa7702",
        legs: [
          {
            departure: "2027-02-10T13:10:00",
            arrival: "2027-02-10T16:05:00",
            duration: 235,
            stops: 0,
            segments: [
              {
                airline: "SK",
                flightNumber: "2801",
                origin: "CPH",
                destination: "LIS",
                departure: "2027-02-10T13:10:00",
                arrival: "2027-02-10T16:05:00",
                duration: 235,
                aircraft: "Airbus A320neo",
              },
            ],
          },
          {
            departure: "2027-02-17T16:55:00",
            arrival: "2027-02-17T21:35:00",
            duration: 220,
            stops: 0,
            segments: [
              {
                airline: "SK",
                flightNumber: "2802",
                origin: "LIS",
                destination: "CPH",
                departure: "2027-02-17T16:55:00",
                arrival: "2027-02-17T21:35:00",
                duration: 220,
                aircraft: "Airbus A320neo",
              },
            ],
          },
        ],
        bookingOptions: [
          {
            providerCode: "LASTMINUTEBRAVOFLY",
            price: 1311,
            currency: "DKK",
            formattedPrice: "1.311 kr.",
            totalPrice: 3931,
            formattedTotalPrice: "3.931 kr.",
            isDirect: false,
            isFreeCancellation: false,
          },
          {
            providerCode: "TRAVELIS",
            price: 1312,
            currency: "DKK",
            formattedPrice: "1.312 kr.",
            totalPrice: 3936,
            formattedTotalPrice: "3.936 kr.",
            isDirect: false,
            isFreeCancellation: false,
          },
        ],
      },
    ],
  };
}

// GET /flights/details?token=...&resultId=... -> { bookingOptions[] WITH providerUrl }
function flightDetailsBody() {
  return {
    resultId: "3868b33a161d690c532847a5d9fa7702",
    bookingOptions: [
      {
        providerCode: "LASTMINUTEBRAVOFLY",
        providerUrl: "https://api.ktemia.com/flights/book?ref=abc123",
        providerDomain: null,
        price: 1311,
        currency: "DKK",
        totalPrice: 3931,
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
  ["/flights/search", SEARCH_OK],
  ["/flights/results", () => jsonResponse(flightResultsBody())],
  ["/flights/details", () => jsonResponse(flightDetailsBody())],
];

it("sends search request, polls results, and enriches booking URL from details", async () => {
  const fetchMock = routeFetch(OK_ROUTES);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
    adults: 3,
  });

  // Verify search POST
  const searchCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/flights/search"))!;
  const searchOpts = searchCall[1] as RequestInit;
  expect(new URL(String(searchCall[0])).pathname).toBe("/flights/search");
  expect(searchOpts.method).toBe("POST");
  expect((searchOpts.headers as Record<string, string>)["X-API-Key"]).toBe("test-fixture");
  const searchBody = JSON.parse(String(searchOpts.body));
  expect(searchBody.origin).toBe("CPH");
  expect(searchBody.destination).toBe("LIS");
  expect(searchBody.departureDate).toBe("2027-02-10");
  expect(searchBody.returnDate).toBe("2027-02-17");
  expect(searchBody.country).toBe("DK");
  expect(searchBody.passengers).toEqual({ adults: 3 });
  expect(searchBody.bags).toBeUndefined();

  // Verify results GET
  const resultsCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/flights/results"))!;
  const resultsUrl = new URL(String(resultsCall[0]));
  expect(resultsUrl.pathname).toBe("/flights/results");
  expect(resultsUrl.searchParams.get("token")).toBe("test-token-123");

  // Verify details GET carries token + resultId
  const detailsCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/flights/details"))!;
  const detailsUrl = new URL(String(detailsCall[0]));
  expect(detailsUrl.pathname).toBe("/flights/details");
  expect(detailsUrl.searchParams.get("token")).toBe("test-token-123");
  expect(detailsUrl.searchParams.get("resultId")).toBe("3868b33a161d690c532847a5d9fa7702");

  // Verify normalized flight offer against the real shape
  expect(result.items).toHaveLength(1);
  const flight = result.items[0];
  expect(flight.airline).toBe("SK");
  expect(flight.direct).toBe(true);
  expect(flight.departAirportCode).toBe("CPH");
  expect(flight.departDate).toBe("2027-02-10");
  expect(flight.arriveDate).toBe("2027-02-10");
  expect(flight.returnDepartDate).toBe("2027-02-17");
  expect(flight.returnArriveDate).toBe("2027-02-17");
  expect(flight.priceBasisDKKPerAdult).toBe(1311);
  expect(flight.bookingUrl).toBe("https://api.ktemia.com/flights/book?ref=abc123");
  expect(result.adapter).toBe("ktemia");
  expect(result.usedMock).toBe(false);
  expect(result.error).toBeUndefined();
});

it("returns empty items and NO_RESULTS error when API reports no results", async () => {
  const fetchMock = routeFetch([
    ["/flights/search", SEARCH_OK],
    ["/flights/results", () => jsonResponse({ flights: [], noResults: true })],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
    adults: 3,
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("NO_RESULTS");
  expect(result.adapter).toBe("ktemia");
});

it("returns error when search fails (non-2xx)", async () => {
  const fetchMock = routeFetch([["/flights/search", () => new Response(null, { status: 500 })]]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
    adults: 3,
  });

  expect(result.items).toEqual([]);
  expect(result.error).toContain("Ktemia search HTTP 500");
});

it("returns rate_limited error on 429", async () => {
  const fetchMock = routeFetch([
    ["/flights/search", () => new Response(null, { status: 429, headers: { "retry-after": "60" } })],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
    adults: 3,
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
    adults: 3,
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
  const fetchMock = routeFetch([
    ["/flights/search", SEARCH_OK],
    [
      "/flights/results",
      () =>
        jsonResponse({
          flights: [
            {
              id: "valid",
              legs: [
                {
                  departure: "2027-02-10T13:10:00",
                  arrival: "2027-02-10T16:05:00",
                  stops: 0,
                  segments: [{ airline: "SK", origin: "CPH", destination: "LIS" }],
                },
                {
                  departure: "2027-02-17T16:55:00",
                  arrival: "2027-02-17T21:35:00",
                  stops: 0,
                  segments: [{ airline: "SK", origin: "LIS", destination: "CPH" }],
                },
              ],
              bookingOptions: [{ providerCode: "X", price: 1000, currency: "DKK", totalPrice: 3000 }],
            },
            { id: "no-price", legs: [], bookingOptions: [{ providerCode: "X", currency: "DKK" }] },
            { id: "negative", legs: [], bookingOptions: [{ providerCode: "X", price: -100, currency: "DKK" }] },
          ],
        }),
    ],
    ["/flights/details", () => jsonResponse(flightDetailsBody())],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
    adults: 3,
  });

  // Only the valid flight with price 1000 should be included
  expect(result.items).toHaveLength(1);
  expect(result.items[0].priceBasisDKKPerAdult).toBe(1000);
});

it("uses cache for repeated queries", async () => {
  const fetchMock = routeFetch(OK_ROUTES);
  vi.stubGlobal("fetch", fetchMock);

  const adapter = new KtemiaFlightAdapter();
  const input = {
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
    adults: 3,
  };

  await adapter.searchFlights(input); // First call - hits API
  await adapter.searchFlights(input); // Second call - served from cache

  // The search POST must happen exactly once; the second call is cache-served.
  const searchCalls = fetchMock.mock.calls.filter(
    (c) => new URL(String(c[0])).pathname === "/flights/search"
  );
  expect(searchCalls).toHaveLength(1);
});

it("stops enriching booking URLs at the first 429 and keeps prices for the rest", async () => {
  function flight(id: string, price: number) {
    return {
      id,
      legs: [
        {
          departure: "2027-02-10T13:10:00",
          arrival: "2027-02-10T16:05:00",
          stops: 0,
          segments: [{ airline: "SK", origin: "CPH", destination: "LIS" }],
        },
        {
          departure: "2027-02-17T16:55:00",
          arrival: "2027-02-17T21:35:00",
          stops: 0,
          segments: [{ airline: "SK", origin: "LIS", destination: "CPH" }],
        },
      ],
      bookingOptions: [{ providerCode: "X", price, currency: "DKK", totalPrice: price * 3 }],
    };
  }

  let detailCalls = 0;
  const fetchMock = routeFetch([
    ["/flights/search", SEARCH_OK],
    ["/flights/results", () => jsonResponse({ flights: [flight("a", 1300), flight("b", 1400), flight("c", 1500)] })],
    [
      "/flights/details",
      () => {
        detailCalls += 1;
        // First detail call succeeds, the second is rate-limited (429).
        return detailCalls === 1
          ? jsonResponse({
              resultId: "a",
              bookingOptions: [{ providerCode: "X", providerUrl: "https://api.ktemia.com/flights/book?ref=a", price: 1300, currency: "DKK", totalPrice: 3900 }],
            })
          : new Response(null, { status: 429 });
      },
    ],
  ]);
  vi.stubGlobal("fetch", fetchMock);

  const result = await new KtemiaFlightAdapter().searchFlights({
    fromAirportCode: "CPH",
    departDate: "2027-02-10",
    returnDate: "2027-02-17",
    destinationId: "LIS",
    adults: 3,
  });

  // All three flights keep their prices; only the first has a booking URL.
  expect(result.items).toHaveLength(3);
  expect(result.items.map((f) => f.priceBasisDKKPerAdult)).toEqual([1300, 1400, 1500]);
  expect(result.items[0].bookingUrl).toBe("https://api.ktemia.com/flights/book?ref=a");
  expect(result.items[1].bookingUrl).toBe("");
  expect(result.items[2].bookingUrl).toBe("");
  // We must NOT keep hammering details after the 429.
  expect(detailCalls).toBe(2);
});

const scopedFlight = { fromAirportCode: "CPH", departDate: "2027-02-10", returnDate: "2027-02-17", destinationId: "LIS", adults: 3 };

it("rejects a missing currency, mismatched group amount and wrong return day", async () => {
  const body = flightResultsBody();
  const base = body.flights[0];
  base.bookingOptions = [{ ...base.bookingOptions[0], currency: "" }];
  vi.stubGlobal("fetch", routeFetch([["/flights/search", SEARCH_OK], ["/flights/results", () => jsonResponse(body)]]));
  expect((await new KtemiaFlightAdapter().searchFlights(scopedFlight)).items).toEqual([]);
  base.bookingOptions = [{ ...base.bookingOptions[0], currency: "DKK", totalPrice: 1311 }];
  expect((await new KtemiaFlightAdapter().searchFlights(scopedFlight)).items).toEqual([]);
  base.bookingOptions[0].totalPrice = 3931;
  base.legs[1].departure = "2027-02-18T16:55:00";
  expect((await new KtemiaFlightAdapter().searchFlights(scopedFlight)).items).toEqual([]);
});

it("keeps the explicit group total, original timestamp, and drops mismatched seller link", async () => {
  const body = flightDetailsBody();
  body.bookingOptions[0].providerCode = "OTHER";
  vi.stubGlobal("fetch", routeFetch([["/flights/search", SEARCH_OK], ["/flights/results", () => jsonResponse(flightResultsBody())], ["/flights/details", () => jsonResponse(body)]]));
  const adapter = new KtemiaFlightAdapter();
  const first = await adapter.searchFlights(scopedFlight);
  expect(first.items[0].quote).toMatchObject({ groupAmountDKK: 3931, adults: 3, currency: "DKK", status: "indicative" });
  expect(first.items[0].bookingUrl).toBe("");
  expect((await adapter.searchFlights(scopedFlight)).items[0].quote?.fetchedAt).toBe(first.items[0].quote?.fetchedAt);
});
