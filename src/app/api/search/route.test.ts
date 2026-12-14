import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { searchTrips } from "@/lib/searchTrips";
import { defaultFormValues } from "@/components/search/defaults";

vi.mock("@/lib/searchTrips", () => ({ searchTrips: vi.fn() }));

const searchTripsMock = vi.mocked(searchTrips);

function post(body: unknown, contentType = "application/json") {
  return POST(new NextRequest("http://localhost/api/search", {
    method: "POST",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

const validBody = { ...defaultFormValues, destinationQuery: "Lissabon" };

beforeEach(() => vi.clearAllMocks());

it("rejects unparseable JSON with 400 and a readable message", async () => {
  const res = await post("{not json");
  expect(res.status).toBe(400);
  const json = await res.json();
  expect(json.status).toBe("error");
  expect(json.error).toBe("Søgningen kunne ikke læses.");
  expect(searchTripsMock).not.toHaveBeenCalled();
});

it("rejects a schema-invalid body with 400 and the zod issues", async () => {
  const res = await post({ ...validBody, travelersAdults: 0 });
  expect(res.status).toBe(400);
  const json = await res.json();
  expect(json.status).toBe("error");
  expect(typeof json.error).toBe("string");
  expect(json.details).toBeDefined();
  expect(searchTripsMock).not.toHaveBeenCalled();
});

it("returns the search result as JSON for a valid body", async () => {
  const payload = { trips: [{ id: "t1" }], source: "mock" };
  searchTripsMock.mockResolvedValue(payload as never);

  const res = await post(validBody);

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(payload);
  expect(searchTripsMock).toHaveBeenCalledWith(expect.objectContaining({
    destinationQuery: "Lissabon",
    departureDate: "2027-02-10",
    returnDate: "2027-02-17",
    dateMode: "fixed",
  }));
});

it("maps a thrown search failure to 500 with a friendly message", async () => {
  searchTripsMock.mockRejectedValue(new Error("adapter exploded"));

  const res = await post(validBody);

  expect(res.status).toBe(500);
  const json = await res.json();
  expect(json.status).toBe("error");
  expect(json.error).toBe("Søgningen kunne ikke gennemføres. Prøv igen om lidt.");
});
