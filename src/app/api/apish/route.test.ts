// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { isApishPilotEnabled } from "@/lib/apish/server";

vi.mock("server-only", () => ({}));

const origin = "http://127.0.0.1:3081";
const sharedInput = {
  dateMode: "fixed", departureDate: "2027-07-12", returnDate: "2027-07-19",
  destinationQuery: "Barcelona", travelersAdults: 2, rooms: 1,
};
const input = {
  ...sharedInput, lang: "da", fromAirportCode: "CPH",
  budgetBasisFlightHotelDKK: 9000, travelTypes: ["City break"], wishes: {},
};
const flight = { kind: "flights", input };
const account = {
  success: true, account: { status: "active", unlimited: false }, plan: null,
  credits: { free: 8, plan: 0, payg: 0 },
};
const outbound = vi.fn<typeof fetch>();

function post(body: unknown = flight, headers: HeadersInit = {}, url = origin) {
  return POST(new Request(`${url}/api/apish`, {
    method: "POST",
    headers: { Host: "127.0.0.1:3081", Origin: origin, "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("APISH_PILOT", "true");
  vi.stubEnv("APISH_KEY", "fake-fixture-key");
  vi.stubEnv("__NEXT_PRIVATE_ORIGIN", origin);
  outbound.mockReset().mockRejectedValue(new Error("Unexpected outbound call"));
  vi.stubGlobal("fetch", outbound);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });


const fetchedAt = "2026-12-22T10:00:00Z";
const flightResults = {
  fetched_at: fetchedAt, currency: "EUR", origin: "CPH", destination: "BCN", depart: input.departureDate,
  return: input.returnDate, applied_filters: { adults: 2 },
  flights: [
    { airline: "Example Air", price: 423, currency: "EUR", stops: 0, segments: [] },
    { airline: "Wrong currency", price: 12, currency: "USD" },
    { airline: "Invalid price", price: 0 },
    { airline: "Connecting Air", price: 313, currency: "EUR", stops: 1 },
  ],
};

function provider(payload: unknown, details: unknown = account) {
  outbound.mockResolvedValueOnce(Response.json(details)).mockResolvedValueOnce(Response.json(payload));
}

function expectDataQuery(path: string, params: Record<string, string>) {
  const url = new URL(path, "https://api.api.sh");
  url.search = new URLSearchParams({ ...params, raw: "0" }).toString();
  const call = outbound.mock.calls[1];
  expect(outbound).toHaveBeenCalledTimes(2);
  expect(String(call[0])).toBe(url.href);
  expect(call[1]).toEqual(expect.objectContaining({ method: "GET", redirect: "error", cache: "no-store", headers: { "x-api-key": "fake-fixture-key" }, signal: expect.any(AbortSignal) }));
}

describe("flight price references", () => {
  it("preserves provider order and group prices, and returns no invented return leg or seller link", async () => {
    provider(flightResults);
    const response = await post();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ kind: "flights", fetchedAt, rows: [
      { airline: "Example Air", price: 423, stops: 0, searchUrl: null },
      { airline: "Connecting Air", price: 313, stops: 1, searchUrl: null },
    ] });
    expectDataQuery("/google-flights/v1/search", { origin: "CPH", destination: "BCN", depart: input.departureDate,
      return: input.returnDate, adults: "2", cabin: "economy", currency: "EUR" });
  });

  it("accepts a minimal flight input and defaults to allowing connections", async () => {
    provider(flightResults);
    const response = await post({ kind: "flights", input: { ...sharedInput, fromAirportCode: " cph " } });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ rows: [{ stops: 0 }, { stops: 1 }] });
    expectDataQuery("/google-flights/v1/search", { origin: "CPH", destination: "BCN", depart: input.departureDate,
      return: input.returnDate, adults: "2", cabin: "economy", currency: "EUR" });
  });

  it("binds and enforces a requested nonstop filter", async () => {
    provider(flightResults);
    const response = await post({ ...flight, input: { ...input, wishes: { directFlight: true } } });
    expect(await response.json()).toMatchObject({ rows: [{ airline: "Example Air", stops: 0 }] });
    expect(new URL(String(outbound.mock.calls[1][0])).searchParams.get("stops")).toBe("nonstop");
  });

  it.each([["HHQ", 200], ["HHH", 503]] as const)("binds Hua Hin to HHQ when the provider echoes %s", async (echo, status) => {
    provider({ ...flightResults, destination: echo });
    const response = await post({ ...flight, input: { ...input, destinationQuery: "Hua Hin", destinationId: "hua_hin" } });
    expect(response.status).toBe(status);
    expectDataQuery("/google-flights/v1/search", { origin: "CPH", destination: "HHQ", depart: input.departureDate,
      return: input.returnDate, adults: "2", cabin: "economy", currency: "EUR" });
  });

  it.each([
    { currency: "USD" }, { origin: "LHR" }, { destination: "BUD" }, { depart: undefined },
    { return: "2027-07-20" }, { applied_filters: { adults: 1 } }, { flights: {} },
  ])("fails closed for missing or incorrect search echoes %j", async (patch) => {
    provider({ ...flightResults, ...patch, detail: "provider details" });
    const response = await post();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("returns valid empty results", async () => {
    provider({ ...flightResults, flights: [] });
    const response = await post();
    expect(await response.json()).toEqual({ kind: "flights", fetchedAt, rows: [] });
  });

  it.each([
    { destinationQuery: "Barce" }, { destinationQuery: "Portugal" }, { destinationQuery: "Spain" },
    { destinationQuery: "Barcelona", destinationId: "lisbon" }, { fromAirportCode: "BCN" },
    { fromAirportCode: undefined }, { fromAirportCode: "CPH1" }, { wishes: { directFlight: "true" } },
    { dateMode: "flex" }, { rooms: 2 }, { returnDate: input.departureDate }, { travelersAdults: 0 },
  ])("rejects unsupported flight search %j before calling the account endpoint", async (patch) => {
    expect((await post({ ...flight, input: { ...input, ...patch } })).status).toBe(400);
    expect(outbound).not.toHaveBeenCalled();
  });
});

describe("independent hotel price references", () => {
  const stay = { ...input, destinationQuery: " Lissabon ", destinationId: "lisbon" };
  const search = { kind: "hotels", input: stay };
  const hotelUrl = "https://www.google.com/travel/hotels/entity/hotel123";
  const stayResults = {
    fetched_at: fetchedAt, currency: "EUR", check_in: input.departureDate, check_out: input.returnDate, adults: 2,
    hotels: [
      { name: "Fixture Hotel", price_value: 89, currency: "€", rating: 4.2, reviews: 7, property_token: "hotel123",
        entity_id: "hotel123", url: hotelUrl, description: "not for clients" },
      { name: "Unpriced hotel", price_value: 99, currency: "USD", rating: 10, reviews: -1, url: "https://www.google.com.evil.test/travel/hotels/entity/x" },
      { name: "", price_value: 5 }, null,
    ],
  };

  it("returns only normalized hotel references for the requested single-room dates", async () => {
    provider(stayResults);
    const response = await post(search);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "hotels", fetchedAt, rows: [
      { name: "Fixture Hotel", nightlyPrice: 89, rating: 4.2, reviewCount: 7, propertyToken: "hotel123", url: hotelUrl },
      { name: "Unpriced hotel", nightlyPrice: null, rating: null, reviewCount: null, propertyToken: null, url: null },
    ] });
    expectDataQuery("/google/v1/hotels", { q: "hotels in Lisbon", check_in: stay.departureDate, check_out: stay.returnDate, adults: "2", currency: "EUR" });
  });

  it.each([
    ["with the same-airport origin", { ...input, destinationQuery: "København" }],
    ["without an origin or travel preferences", { ...sharedInput, destinationQuery: "København" }],
    ["with unrelated fields ignored", { ...sharedInput, destinationQuery: "København", fromAirportCode: "", wishes: null }],
  ] as const)("looks up hotels in København %s", async (_scenario, hotelInput) => {
    provider({ ...stayResults, hotels: [] });
    const response = await post({ kind: "hotels", input: hotelInput });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "hotels", fetchedAt, rows: [] });
    expectDataQuery("/google/v1/hotels", { q: "hotels in københavn", check_in: input.departureDate,
      check_out: input.returnDate, adults: "2", currency: "EUR" });
  });

  it("blocks stays when fewer than three free credits remain", async () => {
    outbound.mockResolvedValueOnce(Response.json({ ...account, credits: { ...account.credits, free: 2 } }));
    expect((await post(search)).status).toBe(503);
    expect(outbound).toHaveBeenCalledTimes(1);
  });

  it.each([{ check_in: "2027-07-11" }, { check_out: undefined }, { adults: "2" }, { currency: "DKK" }, { hotels: null }])(
    "rejects malformed or mismatched hotel envelopes %j", async (patch) => {
      provider({ ...stayResults, ...patch });
      expect((await post(search)).status).toBe(503);
      expect(outbound).toHaveBeenCalledTimes(2);
    },
  );

  it("accepts an exact hotel-airport alias without adding it to mock inventory", async () => {
    provider({ ...stayResults, hotels: [] });
    expect(await (await post({ ...search, input: { ...input, destinationQuery: "budapest" } })).json())
      .toEqual({ kind: "hotels", fetchedAt, rows: [] });
    expect(new URL(String(outbound.mock.calls[1][0])).searchParams.get("q")).toBe("hotels in budapest");
  });
});

describe("hotel review references", () => {
  const search = { kind: "reviews", propertyToken: "hotel123" };
  const reviewUrl = "https://www.google.com/maps/reviews/data=!4m1!1sreview123";
  const reviewResults = {
    property_token: search.propertyToken, place: { rating: 4.5, review_count: 70 }, next_cursor: "p2+c/3=",
    reviews: [
      { id: "review123", rating: 5, published_at: fetchedAt, text: "Private review text", author: { name: "Private name" }, link: reviewUrl },
      { id: "review2", rating: 6, date: "2026-12-20", text: " ", link: "https://www.google.com/url?q=https://evil.test" },
      { id: "review3", link: "http://www.google.com/maps/reviews/data=x" },
      { id: "review4", link: "https://user@www.google.com/maps/reviews/data=x" },
      { id: "review5", link: "https://www.google.com:444/maps/reviews/data=x" },
      { id: "review6", link: "https://www.google.com.evil.test/maps/reviews/data=x" },
      { id: "private@example.test", text: "unusable ID" },
    ],
  };

  it("returns only normalized review metadata, capped at five rows, with one available free credit", async () => {
    provider(reviewResults, { ...account, credits: { ...account.credits, free: 1 } });
    const response = await post(search);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ kind: "reviews", nextCursor: "p2+c/3=", rating: 4.5, reviewCount: 70, rows: [
      { id: "review123", rating: 5, date: fetchedAt, hasText: true, url: reviewUrl },
      { id: "review2", rating: null, date: "2026-12-20", hasText: false, url: null },
      { id: "review3", rating: null, date: null, hasText: false, url: null },
      { id: "review4", rating: null, date: null, hasText: false, url: null },
      { id: "review5", rating: null, date: null, hasText: false, url: null },
    ] });
    expectDataQuery("/google/v1/hotels/reviews", { property_token: "hotel123", limit: "5", sort: "newest" });
  });

  it("round-trips an opaque next-page cursor and preserves an empty final page", async () => {
    provider({ ...reviewResults, reviews: [], next_cursor: null });
    const response = await post({ ...search, cursor: "p2+c/3=" });
    expect(await response.json()).toEqual({ kind: "reviews", rows: [], nextCursor: null, rating: 4.5, reviewCount: 70 });
    expectDataQuery("/google/v1/hotels/reviews", { property_token: "hotel123", limit: "5", sort: "newest", cursor: "p2+c/3=" });
  });

  it("drops unsafe review IDs, dates, links and cursors", async () => {
    provider({ ...reviewResults, next_cursor: "private@example.test", reviews: [
      { id: "ok", date: "private name", link: "https://maps.google.com.evil.test/maps/reviews/a" },
      reviewResults.reviews[6], reviewResults.reviews[5],
    ] });
    expect(await (await post(search)).json()).toMatchObject({ nextCursor: null, rows: [
      { id: "ok", date: null, url: null }, { id: "review6", url: null },
    ] });
  });

  it.each([{ property_token: "different" }, { property_token: undefined }, { reviews: {} }])(
    "rejects malformed or mismatched review envelopes %j", async (patch) => {
      provider({ ...reviewResults, ...patch });
      expect((await post(search)).status).toBe(503);
      expect(outbound).toHaveBeenCalledTimes(2);
    },
  );

  it.each([{ propertyToken: "" }, { propertyToken: "https://example.test/a" }, { cursor: "token&raw=1" }, { cursor: 9 }])(
    "rejects malformed review requests %j before calling the account endpoint", async (patch) => {
      expect((await post({ ...search, ...patch })).status).toBe(400);
      expect(outbound).not.toHaveBeenCalled();
    },
  );
});

describe("local API.SH access", () => {
  it("rechecks free credits for the next search only after the current data call completes", async () => {
    let completeFirst!: (response: Response) => void;
    let markDataStarted!: () => void;
    const dataStarted = new Promise<void>((resolve) => { markDataStarted = resolve; });
    outbound.mockResolvedValueOnce(Response.json(account)).mockImplementationOnce(() => {
      markDataStarted();
      return new Promise((resolve) => { completeFirst = resolve; });
    }).mockResolvedValueOnce(Response.json({ ...account, credits: { ...account.credits, free: 0 } }));
    const first = post();
    await dataStarted;
    const second = post({ ...flight, input: { ...input, travelersAdults: 3 } });
    await new Promise((resolve) => setImmediate(resolve));
    const callsBeforeCompletion = outbound.mock.calls.length;
    completeFirst(Response.json(flightResults));
    expect((await first).status).toBe(200);
    expect((await second).status).toBe(503);
    expect(callsBeforeCompletion).toBe(2);
    expect(outbound).toHaveBeenCalledTimes(3);
  });

  it("deduplicates equivalent overlapping searches without storing results on disk", async () => {
    let complete!: (response: Response) => void;
    let markDataStarted!: () => void;
    const dataStarted = new Promise<void>((resolve) => { markDataStarted = resolve; });
    outbound.mockResolvedValueOnce(Response.json(account)).mockImplementationOnce(() => {
      markDataStarted();
      return new Promise((resolve) => { complete = resolve; });
    });
    const first = post();
    await dataStarted;
    const second = post({ ...flight, input: { ...input, destinationQuery: "BCN", budgetBasisFlightHotelDKK: 10000 } });
    await new Promise((resolve) => setImmediate(resolve));
    complete(Response.json(flightResults));
    const responses = await Promise.all([first, second]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await responses[0].json()).toEqual(await responses[1].json());
    expect(outbound).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["NODE_ENV", "production"], ["APISH_PILOT", "false"], ["APISH_KEY", ""],
    ["__NEXT_PRIVATE_ORIGIN", ""], ["__NEXT_PRIVATE_ORIGIN", "http://0.0.0.0:3081"],
    ["__NEXT_PRIVATE_ORIGIN", "http://localhost:3081"], ["__NEXT_PRIVATE_ORIGIN", "https://127.0.0.1:3081"],
  ])("fails closed for %s=%s even with forged local request headers", async (name, value) => {
    vi.stubEnv(name, value);
    expect(isApishPilotEnabled()).toBe(false);
    const response = await post();
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(outbound).not.toHaveBeenCalled();
  });

  it("accepts Next's internal localhost URL only for the same loopback listener and direct headers", async () => {
    provider(flightResults);
    expect((await post(flight, {
      "X-Forwarded-Host": "127.0.0.1:3081", "X-Forwarded-Proto": "http", "X-Forwarded-For": "127.0.0.1",
    }, "http://localhost:3081")).status).toBe(200);
  });

  it.each([
    [{ Host: "localhost:3081" }, origin], [{ Origin: "" }, origin], [{}, "http://localhost:3082"],
    [{ Origin: "http://example.test" }, origin], [{}, "http://example.test"],
    [{ "X-Forwarded-Host": "example.test" }, origin], [{ "X-Forwarded-Proto": "https" }, origin],
    [{ "X-Forwarded-For": "129.0.0.1" }, origin], [{ "X-Forwarded-For": "127.0.0.1, 127.0.0.1" }, origin],
    [{ Forwarded: "for=127.0.0.1" }, origin],
  ] as const)("rejects unmatched or proxy request metadata %j", async (headers, url) => {
    expect(isApishPilotEnabled()).toBe(true);
    expect((await post(flight, headers as Record<string, string>, url)).status).toBe(404);
    expect(outbound).not.toHaveBeenCalled();
  });

  it.each([
    { ...account, plan: "paid" }, { ...account, account: { ...account.account, status: "inactive" } },
    { ...account, account: { ...account.account, unlimited: true } }, { ...account, success: false },
    { ...account, account: undefined, status: "active" },
    { ...account, credits: { ...account.credits, plan: 1 } }, { ...account, credits: { ...account.credits, payg: 1 } },
    { ...account, credits: { ...account.credits, free: 2 } }, { ...account, credits: { free: "8" } },
  ])("does not run a flight lookup unless a free account can cover the reserve", async (details) => {
    outbound.mockResolvedValueOnce(Response.json({ ...details, secret: "not for clients" }));
    const response = await post(flight, {
      "X-Forwarded-Host": "127.0.0.1:3081", "X-Forwarded-Proto": "http", "X-Forwarded-For": "127.0.0.1",
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(outbound).toHaveBeenCalledExactlyOnceWith(new URL("https://api.api.sh/v1/account?raw=0"), expect.objectContaining({
      method: "GET", redirect: "error", cache: "no-store", headers: { "x-api-key": "fake-fixture-key" }, signal: expect.any(AbortSignal),
    }));
  });
});
