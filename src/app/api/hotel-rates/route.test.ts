import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";
import { byCity } from "@/lib/hotelCatalog";
import { readRates } from "@/lib/hotelRates";
import { defaultFormValues } from "@/components/search/defaults";

vi.mock("@/lib/hotelCatalog", () => ({ byCity: vi.fn() }));
vi.mock("@/lib/hotelRates", () => ({ readRates: vi.fn() }));

const byCityMock = vi.mocked(byCity);
const readRatesMock = vi.mocked(readRates);

const hotel = { id: "226880", name: "Hotel Test", city: "Lisboa", country: "Portugal" };

function post(body: unknown, contentType = "application/json") {
  return POST(new Request("http://localhost/api/hotel-rates", {
    method: "POST",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

const validBody = {
  ...defaultFormValues,
  destinationQuery: "Lissabon",
  hotelId: hotel.id,
  travelersAdults: 2,
  rooms: 1,
};

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  byCityMock.mockReturnValue([hotel] as never);
  readRatesMock.mockReturnValue({ amountEUR: 512, taxEUR: null, label: "7 nætter", nights: 7 } as never);
});
afterEach(() => vi.unstubAllGlobals());

it("answers 404 outside local development", async () => {
  vi.stubEnv("NODE_ENV", "production");
  expect((await post(validBody)).status).toBe(404);
});

it("answers 400 without a JSON content type", async () => {
  expect((await post(validBody, "text/plain")).status).toBe(400);
});

it("answers 400 when the body does not parse or fails the schema", async () => {
  expect((await post("{not json")).status).toBe(400);
  expect((await post({ ...validBody, travelersAdults: 0 })).status).toBe(400);
});

it("answers 400 when the hotel is unknown for the destination", async () => {
  byCityMock.mockReturnValue([] as never);
  expect((await post(validBody)).status).toBe(400);
});

it("answers 400 for every business rule it enforces", async () => {
  for (const patch of [
    { destinationId: "LIS" },
    { travelersAdults: 5 },
    { rooms: 3 },
    { rooms: 3, travelersAdults: 2 },
  ] as const) {
    expect((await post({ ...validBody, ...patch })).status).toBe(400);
  }
});

it("returns the observed rate and caches it for repeated reads", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response("<html><title>Hotel Test - Official Website</title></html>", { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);

  const first = await post(validBody);
  expect(first.status).toBe(200);
  const json = await first.json();
  expect(json.source).toContain("codice=" + hotel.id);
  expect(json.rate).toEqual({ amountEUR: 512, taxEUR: null, label: "7 nætter", nights: 7 });
  expect(readRatesMock).toHaveBeenCalledOnce();

  // Second read must be served from the in-process cache, not the provider.
  const second = await post(validBody);
  expect(second.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await second.json()).toEqual(json);
});

it("answers 502 when the upstream fetch fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));

  // The previous test armed the 2s read throttle and a distinct date keeps
  // this request out of its cache; wait for both guards to clear.
  await new Promise(resolve => setTimeout(resolve, 2100));
  const res = await post({ ...validBody, departureDate: "2027-03-01", returnDate: "2027-03-08" });
  expect(res.status).toBe(502);
}, 15000);

it("looks up rates for flexible dates using the base dates", async () => {
  // A flexible search must still reach the provider: offsets are applied only when
  // the trip is scored, so the form's own dates are the ones queried here. Its own
  // date pair and a throttle wait keep it clear of the tests above.
  const fetchMock = vi.fn().mockResolvedValue(
    new Response("<html><title>Hotel Test - Official Website</title></html>", { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  await new Promise(resolve => setTimeout(resolve, 2100));
  const res = await post({
    ...validBody, dateMode: "flex", flexDays: 3,
    departureDate: "2027-05-01", returnDate: "2027-05-08",
  });
  expect(res.status).toBe(200);
  const json = await res.json();
  expect(json.source).toContain("codice=" + hotel.id);
  expect(json.rate).toEqual({ amountEUR: 512, taxEUR: null, label: "7 nætter", nights: 7 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
}, 15000);
