import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";
import { parseStay, propertyId } from "@/lib/lisbonHotel";
import { defaultFormValues } from "@/components/search/defaults";

vi.mock("@/lib/lisbonHotel", () => ({
  hotelPage: "https://book.octorate.com/octobook/site/reservation/index.xhtml",
  propertyId: "226880",
  parseStay: vi.fn(),
}));

const parseStayMock = vi.mocked(parseStay);

function post(body: unknown, contentType = "application/json") {
  return POST(new Request("http://localhost/api/hotel-example", {
    method: "POST",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

// rooms must equal ceil(travelersAdults / 2) for this seller.
const validBody = {
  ...defaultFormValues,
  dateMode: "fixed",
  destinationQuery: "Lissabon",
  destinationId: undefined,
  travelersAdults: 2,
  rooms: 1,
};

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  parseStayMock.mockReturnValue({ totalDKK: 10683.57, rooms: 1 } as never);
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

it("answers 400 for every Lisbon-specific and party-size rule", async () => {
  for (const patch of [
    { dateMode: "flex" },
    { destinationQuery: "Gran Canaria" },
    { destinationId: "GC" },
    { travelersAdults: 5 },
    { rooms: 2, travelersAdults: 2 }, // seller wants ceil(2/2) = 1 room
    { rooms: 3, travelersAdults: 5 }, // seller wants ceil(5/2) = 3, but >4 adults
  ] as const) {
    expect((await post({ ...validBody, ...patch })).status, JSON.stringify(patch)).toBe(400);
  }
});

it("accepts the Lisbon aliases and the seller's room formula", async () => {
  // Fetch must be stubbed: the route hits the seller for every cache miss.
  // A fresh Response per call matters - a Response body can only be read once.
  vi.stubGlobal("fetch", vi.fn().mockImplementation(() =>
    Promise.resolve(new Response("<html><title>Hotel Test</title></html>", { status: 200 })),
  ));
  for (const destinationQuery of ["Lissabon", "lisbon", "LISBOA"]) {
    expect((await post({ ...validBody, destinationQuery })).status, destinationQuery).toBe(200);
  }
  // ceil(3/2) = 2 rooms for three adults.
  expect((await post({ ...validBody, travelersAdults: 3, rooms: 2 })).status).toBe(200);
});

it("returns the observed stay and caches it so the seller is hit once", async () => {
  // The alias test above can arm the failure pause; a distinct date keeps this
  // request out of its cache and clears the window in the route's own clock.
  // A fresh Response per call: a Response body can only be read once.
  const fetchMock = vi.fn().mockImplementation(() =>
    Promise.resolve(new Response("<html><title>Hotel Test</title></html>", { status: 200 })),
  );
  vi.stubGlobal("fetch", fetchMock);
  const distinct = { ...validBody, departureDate: "2027-04-01", returnDate: "2027-04-08" };

  const first = await post(distinct);
  expect(first.status).toBe(200);
  const json = await first.json();
  expect(json.stay).toEqual({ totalDKK: 10683.57, rooms: 1 });
  expect(json.source).toContain(`codice=${propertyId}`);
  expect(parseStayMock).toHaveBeenCalledOnce();

  const second = await post(distinct);
  expect(second.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await second.json()).toEqual(json);
});

it("answers 503 when the seller fetch fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));

  // A distinct date keeps this out of every cache the earlier tests filled.
  const res = await post({ ...validBody, departureDate: "2027-05-01", returnDate: "2027-05-08" });
  expect(res.status).toBe(503);
});
