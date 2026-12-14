import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StayApiAdapter } from "./stayapi";
import { cache } from "@/lib/cache";

// vi.hoisted runs before the vi.mock factory, so a test can clear the key
// (guard) while the rest of the file runs with a key present.
const configMock = vi.hoisted(() => ({
  env: { stayApiKey: "test-key" as string | undefined, cacheTtlSeconds: 300 },
}));
vi.mock("@/lib/config", () => ({ env: configMock.env }));

const checkIn = "2027-02-10";
const checkOut = "2027-02-17";

beforeEach(() => {
  configMock.env.stayApiKey = "test-key";
  cache.clear();
});
afterEach(() => vi.unstubAllGlobals());

function stubFetch(payload: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(typeof payload === "string" ? payload : JSON.stringify(payload), { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("returns no-key when the API key is missing", async () => {
  configMock.env.stayApiKey = undefined;
  const fetchMock = stubFetch({});

  const result = await new StayApiAdapter().searchHotels({
    destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(fetchMock).not.toHaveBeenCalled();
  expect(result.items).toEqual([]);
  expect(result.error).toBe("no key");
  expect(result.usedMock).toBe(false);
});

it("returns no hotel id when the internal destinationId is unusable", async () => {
  const fetchMock = stubFetch({});

  for (const destinationId of [null, "", "X"]) {
    const result = await new StayApiAdapter().searchHotels({
      destinationId, checkInDate: checkIn, checkOutDate: checkOut,
    });
    expect(result.error).toBe("no hotel id");
    expect(result.items).toEqual([]);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it("reports the HTTP status when the provider errors", async () => {
  const fetchMock = stubFetch({}, 401);

  const result = await new StayApiAdapter().searchHotels({
    destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(fetchMock).toHaveBeenCalledOnce();
  expect(result.items).toEqual([]);
  expect(result.error).toBe("StayAPI HTTP 401");
});

it("sends the key as x-api-key to the booking/prices endpoint", async () => {
  const fetchMock = stubFetch([]);

  await new StayApiAdapter().searchHotels({
    destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut,
  });

  const [url, options] = fetchMock.mock.calls[0];
  expect(new URL(url).origin).toBe("https://api.stayapi.com");
  expect(new URL(url).pathname).toBe("/v1/booking/hotel/prices");
  expect(new URL(url).searchParams.get("hotel_id")).toBe("1234");
  expect(new URL(url).searchParams.get("check_in")).toBe(checkIn);
  expect(new URL(url).searchParams.get("check_out")).toBe(checkOut);
  expect(options.headers["x-api-key"]).toBe("test-key");
});

it("normalises both a bare array and a single-object envelope", async () => {
  const one = { hotel_id: 55, name: "Cloud One", area: "Baixa", price: 950, rating: 8.2, review_count: 400, booking_url: "https://b/1" };

  for (const payload of [[one], one] as const) {
    stubFetch(payload);
    const result = await new StayApiAdapter().searchHotels({
      destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut,
    });

    expect(result.items).toHaveLength(1);
    const offer = result.items[0];
    expect(offer.id).toBe("sa_55_2027-02-10");
    expect(offer.name).toBe("Cloud One");
    expect(offer.areaLabel).toBe("Baixa");
    expect(offer.priceBasisDKKPerRoom).toBe(950);
    expect(offer.rating).toBe(8.2);
    expect(offer.reviewCount).toBe(400);
    expect(offer.destinationId).toBe("1234");
    expect(offer.bookingUrl).toBe("https://b/1");
    expect(offer.checkInDate).toBe(checkIn);
    expect(offer.checkOutDate).toBe(checkOut);
    cache.clear();
  }
});

it("falls back to the requested hotel id when the payload omits hotel_id", async () => {
  stubFetch([{}]);

  const result = await new StayApiAdapter().searchHotels({
    destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(result.items[0].id).toBe("sa_1234_2027-02-10");
  expect(result.items[0].destinationId).toBe("1234");
  expect(result.items[0].name).toBe("Hotel");
  expect(result.items[0].beachDistanceKm).toBeNull();
  expect(result.items[0].cityTaxDKKPerPerson).toBeNull();
});

it("returns [] and no error for an empty array envelope", async () => {
  stubFetch([]);

  const result = await new StayApiAdapter().searchHotels({
    destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBeUndefined();
});

it("returns a failed result instead of throwing when fetch rejects", async () => {
  const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
  vi.stubGlobal("fetch", fetchMock);

  const result = await new StayApiAdapter().searchHotels({
    destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("network down");
});

it("caches a successful result so the provider is hit once", async () => {
  const fetchMock = stubFetch([{ hotel_id: 55, name: "Cloud One", price: 950 }]);

  const input = { destinationId: "1234", checkInDate: checkIn, checkOutDate: checkOut };
  const first = await new StayApiAdapter().searchHotels(input);
  const second = await new StayApiAdapter().searchHotels(input);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(second).toEqual(first);
});
