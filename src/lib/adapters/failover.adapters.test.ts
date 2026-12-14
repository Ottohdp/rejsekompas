// End-to-end failover proof with the REAL manager and adapter classes (network
// stubbed to answer 429 for the first provider). Verifies the chain actually falls
// through to the next API and parks the dead provider on the following search.
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/config", () => ({
  env: {
    ktemiaKey: "ktemia-fixture",
    stayApiKey: "stayapi-fixture",
    makcorpsKey: "fixture",
    fallbackCooldownSeconds: 900,
    cacheTtlSeconds: 0,
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("real hotel manager falls from ktemia (429) through inactive stayapi to makcorps and parks ktemia", async () => {
  const { HotelAdapterManager } = await import("./hotel/manager");
  const { MakcorpsAdapter } = await import("./hotel/makcorps");
  const { offersForDates } = await import("@/lib/mockOffers");
  const { hotels } = offersForDates("2027-02-10", "2027-02-17", "CPH");

  const fetchSpy = vi.fn(async (url: string | URL) => {
    if (String(url).includes("ktemia.com")) return new Response(null, { status: 429 });
    return new Response(null, { status: 503 });
  });
  vi.stubGlobal("fetch", fetchSpy);
  vi.spyOn(MakcorpsAdapter.prototype, "searchHotels").mockResolvedValue({
    items: [hotels[0]],
    source: "api",
    adapter: "makcorps",
    usedMock: false,
  });

  const manager = new HotelAdapterManager();
  expect(manager.order()).toEqual(["ktemia", "stayapi", "makcorps", "mock"]);

  const first = await manager.searchHotels({
    destinationId: "LPA",
    destinationName: "Gran Canaria",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
  });

  expect(first.adapter).toBe("makcorps");
  expect(first.attempts?.map((a) => `${a.adapter}:${a.outcome}`)).toEqual(["ktemia:error", "stayapi:empty", "makcorps:success"]);
  // "rate_limited" with no items is treated as a provider fault worth parking.
  expect(manager.parked().map((p) => p.adapter)).toEqual(["ktemia"]);

  const ktemiaCallsBefore = fetchSpy.mock.calls.filter(([u]) => String(u).includes("ktemia")).length;
  await manager.searchHotels({
    destinationId: "LPA",
    destinationName: "Gran Canaria",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
  });
  const ktemiaCallsAfter = fetchSpy.mock.calls.filter(([u]) => String(u).includes("ktemia")).length;

  expect(ktemiaCallsAfter).toBe(ktemiaCallsBefore); // skipped while parked
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});
