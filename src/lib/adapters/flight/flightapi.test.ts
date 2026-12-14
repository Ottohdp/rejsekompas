import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FlightApiAdapter } from "./flightapi";
import { cache } from "@/lib/cache";

// The config mock lives in a mutable object so a single test can clear the
// key (guard) while the rest of the file runs with a key present. vi.hoisted
// runs before the vi.mock factory, which is hoisted to the top of the file.
const configMock = vi.hoisted(() => ({ env: { flightApiKey: "test-fixture" as string | undefined, cacheTtlSeconds: 300 } }));
vi.mock("@/lib/config", () => ({ env: configMock.env }));

const depart = "2027-02-10";
const back = "2027-02-17";

beforeEach(() => {
  configMock.env.flightApiKey = "test-fixture";
  cache.clear();
});
afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn().mockImplementation(
    typeof response === "function" ? response : () => Promise.resolve(response),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

it("returns no-key when the API key is missing", async () => {
  configMock.env.flightApiKey = undefined;
  const fetchMock = stubFetch(new Response("{}", { status: 200 }));

  const result = await new FlightApiAdapter().searchFlights({
    fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId: "LIS",
  });

  expect(fetchMock).not.toHaveBeenCalled();
  expect(result.items).toEqual([]);
  expect(result.error).toBe("no key");
  expect(result.usedMock).toBe(false);
});

it("returns no destination code when the internal id is unusable", async () => {
  const fetchMock = stubFetch(new Response("{}", { status: 200 }));

  for (const destinationId of [null, "", "X"]) {
    const result = await new FlightApiAdapter().searchFlights({
      fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId,
    });
    expect(result.error).toBe("no destination code");
    expect(result.items).toEqual([]);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it("reports the HTTP status when the provider errors", async () => {
  const fetchMock = stubFetch(new Response("{}", { status: 503 }));

  const result = await new FlightApiAdapter().searchFlights({
    fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId: "LIS",
  });

  expect(fetchMock).toHaveBeenCalledOnce();
  expect(result.items).toEqual([]);
  expect(result.error).toBe("FlightAPI HTTP 503");
});

it("normalises both array and {data:[…]} envelopes into offers", async () => {
  const single = [
    { airline: "SAS", direct: true, price: 899, booking_url: "https://b/1" },
    { airline: "Norwegian", direct: false, price: 640, url: "https://b/2" },
  ];
  const envelope = { data: [{ airline: "Ryanair", direct: true, price: 450, booking_url: "https://b/3" }] };

  for (const [payload, airline, price, booking] of [
    [single[0], "SAS", 899, "https://b/1"],
    [single[1], "Norwegian", 640, "https://b/2"],
    [envelope.data[0], "Ryanair", 450, "https://b/3"],
  ] as const) {
    stubFetch(new Response(JSON.stringify([payload]), { status: 200 }));
    const result = await new FlightApiAdapter().searchFlights({
      fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId: "LIS",
    });

    expect(result.items).toHaveLength(1);
    const offer = result.items[0];
    expect(offer.airline).toBe(airline);
    expect(offer.priceBasisDKKPerAdult).toBe(price);
    expect(offer.bookingUrl).toBe(booking);
    expect(offer.departAirportCode).toBe("CPH");
    expect(offer.destinationId).toBe("LIS");
    expect(offer.returnArriveDate).toBe(back);
    cache.clear();
  }
});

it("treats a missing price as 0 and a missing booking url as empty", async () => {
  stubFetch(new Response(JSON.stringify([{}]), { status: 200 }));

  const result = await new FlightApiAdapter().searchFlights({
    fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId: "LIS",
  });

  expect(result.items).toHaveLength(1);
  expect(result.items[0].priceBasisDKKPerAdult).toBe(0);
  expect(result.items[0].bookingUrl).toBe("");
  expect(result.items[0].airline).toBe("Unknown");
  expect(result.items[0].direct).toBe(false);
});

it("returns a failed result instead of throwing when fetch rejects", async () => {
  stubFetch(() => Promise.reject(new Error("socket hang up")));

  const result = await new FlightApiAdapter().searchFlights({
    fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId: "LIS",
  });

  expect(result.items).toEqual([]);
  expect(result.error).toBe("socket hang up");
});

it("caches a successful result so the provider is hit once", async () => {
  const fetchMock = stubFetch(new Response(JSON.stringify([{ airline: "SAS", price: 899 }]), { status: 200 }));

  const input = { fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId: "LIS" };
  const first = await new FlightApiAdapter().searchFlights(input);
  const second = await new FlightApiAdapter().searchFlights(input);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(second).toEqual(first);
});

it("sends the key as a path segment over HTTPS", async () => {
  const fetchMock = stubFetch(new Response("{}", { status: 503 }));

  await new FlightApiAdapter().searchFlights({
    fromAirportCode: "CPH", departDate: depart, returnDate: back, destinationId: "LIS",
  });

  const url = new URL(fetchMock.mock.calls[0][0]);
  expect(url.origin).toBe("https://api.flightapi.io");
  expect(url.pathname).toBe("/trackbyroute/test-fixture");
  expect(url.searchParams.get("date")).toBe("20270210");
  expect(url.searchParams.get("airport1")).toBe("CPH");
  expect(url.searchParams.get("airport2")).toBe("LIS");
});
