import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";
import { parseMonth } from "@/lib/airhint";
import { hotelAirport } from "@/lib/hotelFlights";
import { listDestinations } from "@/lib/mockOffers";
import { defaultFormValues } from "@/components/search/defaults";

vi.mock("@/lib/airhint", () => ({ parseMonth: vi.fn() }));
vi.mock("@/lib/hotelFlights", () => ({ hotelAirport: vi.fn() }));
vi.mock("@/lib/mockOffers", () => ({
  listDestinations: vi.fn(),
  EXTERNAL_DESTINATION_CODES: { LIS: { flight: "LIS" } },
}));

const parseMonthMock = vi.mocked(parseMonth);
const hotelAirportMock = vi.mocked(hotelAirport);
const listDestinationsMock = vi.mocked(listDestinations);

const city = { id: "LIS", nameDa: "Lissabon", nameEn: "Lisbon", flight: "LIS" };

function post(body: unknown, contentType = "application/json") {
  return POST(new Request("http://localhost/api/flight-examples", {
    method: "POST",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

const validBody = {
  ...defaultFormValues,
  dateMode: "fixed",
  fromAirportCode: "CPH",
  destinationQuery: "Lissabon",
  departureDate: "2027-02-10",
  returnDate: "2027-02-17",
};

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("fixture", { status: 200 })));
  listDestinationsMock.mockReturnValue([city] as never);
  hotelAirportMock.mockReturnValue("LIS" as never);
  parseMonthMock.mockReturnValue([
    { depart: "2027-02-10", back: "2027-02-17", price: 899, airline: "SAS", url: "https://b/1" },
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

it("answers 400 when the destinationId contradicts the matched city", async () => {
  // The route only rejects a mismatch when a destinationId is supplied; an
  // unmatched query alone falls through to the airport mapping below.
  expect((await post({ ...validBody, destinationId: "GC" })).status).toBe(400);
});

it("answers 400 unless the origin is one of the supported Danish airports", async () => {
  for (const fromAirportCode of ["AMS", "CPH", "BLL", "AAL"] as const) {
    const res = await post({ ...validBody, fromAirportCode });
    expect(res.status, fromAirportCode).toBe(fromAirportCode === "AMS" ? 400 : 200);
  }
});

it("answers 400 when the destination would be the origin", async () => {
  hotelAirportMock.mockReturnValue("CPH" as never);
  expect((await post(validBody)).status).toBe(400);
});

it("returns the closest rows and marks an exact date match", async () => {
  const rows = [
    { depart: "2027-02-10", back: "2027-02-17", price: 899, airline: "SAS", url: "https://b/1" },
    { depart: "2027-02-11", back: "2027-02-18", price: 640, airline: "Norwegian", url: "https://b/2" },
    { depart: "2026-12-01", back: "2026-12-08", price: 500, airline: "Ryanair", url: "https://b/3" },
  ];
  parseMonthMock.mockReturnValue(rows as never);

  const res = await post(validBody);

  expect(res.status).toBe(200);
  const json = await res.json();
  expect(json.exact).toBe(true);
  expect(json.rows).toHaveLength(1);
  expect(json.rows[0].price).toBe(899);
  expect(json.source).toContain("/CPH/LIS/");
});

it("answers 503 when no verifiable row can be parsed", async () => {
  parseMonthMock.mockReturnValue([] as never);

  // A distinct month keeps this out of the cache the exact-match test filled.
  const res = await post({ ...validBody, departureDate: "2027-05-01", returnDate: "2027-05-08" });
  expect(res.status).toBe(503);
});

it("answers 503 when the provider fetch fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));

  // Another distinct month keeps this out of both earlier caches.
  const res = await post({ ...validBody, departureDate: "2027-06-01", returnDate: "2027-06-08" });
  expect(res.status).toBe(503);
});
