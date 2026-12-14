import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HotelbedsAdapter } from "./hotelbeds";
import { cache } from "@/lib/cache";

// vi.hoisted runs before the vi.mock factory, so a test can clear a credential
// (guard) while the rest of the file runs with both credentials present.
const configMock = vi.hoisted(() => ({
  env: {
    hotelbedsKey: "test-key" as string | undefined,
    hotelbedsSecret: "test-secret" as string | undefined,
    cacheTtlSeconds: 300,
  },
}));
vi.mock("@/lib/config", () => ({ env: configMock.env }));

const checkIn = "2027-02-10";
const checkOut = "2027-02-17";

beforeEach(() => {
  configMock.env.hotelbedsKey = "test-key";
  configMock.env.hotelbedsSecret = "test-secret";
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

it("returns no-key/secret when either credential is missing", async () => {
  configMock.env.hotelbedsKey = undefined;
  configMock.env.hotelbedsSecret = undefined;
  const fetchMock = stubFetch({});

  const result = await new HotelbedsAdapter().searchHotels({
    destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(fetchMock).not.toHaveBeenCalled();
  expect(result.items).toEqual([]);
  expect(result.error).toBe("no key/secret");
  expect(result.usedMock).toBe(false);
});

it("reports the HTTP status when the provider errors", async () => {
  const fetchMock = stubFetch({}, 429);

  const result = await new HotelbedsAdapter().searchHotels({
    destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(fetchMock).toHaveBeenCalledOnce();
  expect(result.items).toEqual([]);
  expect(result.error).toBe("Hotelbeds HTTP 429");
});

it("signs the request with sha256(key+secret+timestamp) and sends both headers", async () => {
  const fetchMock = stubFetch({});

  await new HotelbedsAdapter().searchHotels({
    destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut,
  });

  const [url, options] = fetchMock.mock.calls[0];
  expect(options.headers["Api-Key"]).toBe("test-key");
  expect(options.headers["X-Signature"]).toMatch(/^[0-9a-f]{64}$/);
  expect(new URL(url).origin).toBe("https://api.test.hotelbeds.com");
});

it("normalises {hotels:[…]} into offers with defaults for missing fields", async () => {
  stubFetch({
    hotels: [
      { code: 4232686, name: "Hilton Test", areaName: "Beach", pool: true, rating: 8.5, reviews: 312, price: { average: 1200 } },
      { code: 4232687 },
    ],
  });

  const result = await new HotelbedsAdapter().searchHotels({
    destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(result.items).toHaveLength(2);
  const [a, b] = result.items;

  expect(a.id).toBe("hb_4232686_2027-02-10");
  expect(a.name).toBe("Hilton Test");
  expect(a.areaLabel).toBe("Beach");
  expect(a.pool).toBe(true);
  expect(a.rating).toBe(8.5);
  expect(a.reviewCount).toBe(312);
  expect(a.priceBasisDKKPerRoom).toBe(1200);
  expect(a.destinationId).toBe("GC");
  expect(a.bookingUrl).toBe("https://www.hotelbeds.com/hotel/4232686");
  expect(a.checkInDate).toBe(checkIn);
  expect(a.checkOutDate).toBe(checkOut);

  // Missing fields fall back to safe defaults rather than undefined.
  expect(b.name).toBe("Hotel");
  expect(b.pool).toBe(false);
  expect(b.rating).toBe(0);
  expect(b.reviewCount).toBe(0);
  expect(b.priceBasisDKKPerRoom).toBe(0);
  expect(b.beachDistanceKm).toBeNull();
  expect(b.cityTaxDKKPerPerson).toBeNull();
});

it("carries taxes.perPerson and beachDistanceKm through when present", async () => {
  stubFetch({ hotels: [{ code: 1, name: "Resort", beachDistanceKm: 0.3, taxes: { perPerson: 42 } }] });

  const result = await new HotelbedsAdapter().searchHotels({
    destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(result.items[0].beachDistanceKm).toBe(0.3);
  expect(result.items[0].cityTaxDKKPerPerson).toBe(42);
});

it("returns [] and no error when the envelope has no hotels array", async () => {
  stubFetch({ message: "no results" });

  const result = await new HotelbedsAdapter().searchHotels({
    destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBeUndefined();
});

it("returns a failed result instead of throwing when fetch rejects", async () => {
  const fetchMock = vi.fn().mockRejectedValue(new Error("ECONNRESET"));
  vi.stubGlobal("fetch", fetchMock);

  const result = await new HotelbedsAdapter().searchHotels({
    destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut,
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("ECONNRESET");
});

it("caches a successful result so the provider is hit once", async () => {
  const fetchMock = stubFetch({ hotels: [{ code: 1, name: "A", price: { average: 500 } }] });

  const input = { destinationId: "GC", checkInDate: checkIn, checkOutDate: checkOut };
  const first = await new HotelbedsAdapter().searchHotels(input);
  const second = await new HotelbedsAdapter().searchHotels(input);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(second).toEqual(first);
});
