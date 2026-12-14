import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";
import { fetchSunsetPrices, sunsetBlocked, SUNSET_CITIES } from "@/lib/sunsetHotels";
import { defaultFormValues } from "@/components/search/defaults";

vi.mock("@/lib/sunsetHotels", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sunsetHotels")>();
  return {
    ...actual,
    fetchSunsetPrices: vi.fn(),
    sunsetBlocked: vi.fn(() => false),
  };
});

const fetchSunsetPricesMock = vi.mocked(fetchSunsetPrices);
const sunsetBlockedMock = vi.mocked(sunsetBlocked);

const city = SUNSET_CITIES[0];

function post(body: unknown, contentType = "application/json") {
  return POST(new Request("http://localhost/api/sunset-prices", {
    method: "POST",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

const validBody = {
  ...defaultFormValues,
  dateMode: "fixed",
  travelersAdults: 2,
  cityKey: city.key,
};

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  sunsetBlockedMock.mockReturnValue(false);
  fetchSunsetPricesMock.mockResolvedValue([
    { hotelName: "Test Resort", priceDKK: 3200 },
  ] as never);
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

it("answers 400 for an unknown city, a non-fixed mode or too many adults", async () => {
  for (const patch of [
    { cityKey: "nowhere" },
    { dateMode: "flex" },
    { travelersAdults: 7 },
  ] as const) {
    expect((await post({ ...validBody, ...patch })).status).toBe(400);
  }
});

it("answers 400 unless the stay is a whole number of nights between 1 and 30", async () => {
  for (const [departureDate, returnDate] of [
    ["2027-02-10", "2027-02-14"], // 4 nights, valid shape but checked below
    ["2027-02-10", "2027-02-10"], // 0 nights
    ["2027-02-10", "2027-01-01"], // negative
    ["2027-02-10", "2027-03-15"], // 33 nights
  ] as const) {
    const res = await post({ ...validBody, departureDate, returnDate });
    const expected = departureDate === "2027-02-10" && returnDate === "2027-02-14" ? 200 : 400;
    expect(res.status, `${departureDate} -> ${returnDate}`).toBe(expected);
  }
});

it("returns the offers and caches them so the platform is hit once", async () => {
  // Wait out the 4s read throttle the earlier valid read armed.
  await new Promise(resolve => setTimeout(resolve, 4100));
  const first = await post(validBody);
  expect(first.status).toBe(200);
  const json = await first.json();
  expect(json.offers).toEqual([{ hotelName: "Test Resort", priceDKK: 3200 }]);
  expect(json.source).toBe(city.baseUrl);
  expect(fetchSunsetPricesMock).toHaveBeenCalledOnce();

  const second = await post(validBody);
  expect(second.status).toBe(200);
  expect(fetchSunsetPricesMock).toHaveBeenCalledTimes(1);
  expect(await second.json()).toEqual(json);
}, 20000);

it("answers 429 while the platform is rate-limited", async () => {
  sunsetBlockedMock.mockReturnValue(true);

  // A distinct date keeps this out of the cache the nights test filled.
  const res = await post({ ...validBody, departureDate: "2027-04-01", returnDate: "2027-04-08" });
  expect(res.status).toBe(429);
  expect(fetchSunsetPricesMock).not.toHaveBeenCalled();
});

it("answers 502 when the platform fetch throws", async () => {
  fetchSunsetPricesMock.mockRejectedValue(new Error("bot=1"));

  // A distinct date keeps this out of the cache; wait out the 4s throttle too.
  await new Promise(resolve => setTimeout(resolve, 4100));
  const res = await post({ ...validBody, departureDate: "2027-03-01", returnDate: "2027-03-08" });
  expect(res.status).toBe(502);
}, 20000);
