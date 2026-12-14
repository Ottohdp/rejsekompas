// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
let sunset: typeof import("./sunsetHotels");

const stay = { from: "2027-02-10", to: "2027-02-17", adults: 2, children: 0 };
const search = (key = "lisbon") => sunset.fetchSunsetPrices(sunset.SUNSET_CITIES.find(c => c.key === key)!, stay);
const request = vi.fn<typeof fetch>();
beforeEach(async () => {
  vi.resetModules();
  sunset = await import("./sunsetHotels");
  vi.useFakeTimers();
  vi.stubGlobal("fetch", request.mockReset());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
async function settle<T>(work: Promise<T>) {
  const result = work.catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  return result;
}

it.each([403, 429, 200])("stops on refusal (%i) without polling an undefined jid", async status => {
  request.mockImplementation(async () => new Response('{"bot":1}', { status }));
  const result = await settle(search());
  expect(request).toHaveBeenCalledTimes(1);
  expect(result).toBeInstanceOf(Error);
});
const pending = { jid: "parent", done: false };
const ready = { ...pending, done: true, finished: "yes" };
const card = '<div class="js-hotellist-hotels"><li><span>7900 DKK</span><a href="/property/a">Hotel A</a></li></div>';
const needs = '<div class="js-need-avail"></div>';

it("bounds pending parent polling but still reads the Hamburg list in the same session", async () => {
  const start = Date.now();
  request.mockResolvedValueOnce(new Response(needs)).mockImplementation(async url =>
    String(url).includes("/check/") ? Response.json(pending) : new Response(card));
  expect(await settle(search("hamburg"))).toMatchObject([{ totalDkk: 7900 }]);
  expect(Date.now() - start).toBeLessThanOrEqual(15000);
  expect(new Set(request.mock.calls.map(([url]) => new URL(String(url)).searchParams.get("ui"))).size).toBe(1);
});

it("fails a missing parent id instead of polling", async () => {
  request.mockImplementation(async () => Response.json({ done: false }));
  expect(await settle(search())).toBeInstanceOf(Error);
  expect(request).toHaveBeenCalledTimes(1);
});

it("uses a completed parent even if the last response omits jid", async () => {
  request.mockResolvedValueOnce(Response.json(pending)).mockResolvedValueOnce(Response.json({ done: true, finished: "yes" }))
    .mockResolvedValueOnce(new Response('<div class="js-hotellist-hotels"></div>'));
  expect(await settle(search())).toEqual([]);
  expect(request).toHaveBeenCalledTimes(3);
});

it("does not mistake an unfinished list or challenge for no inventory", async () => {
  request.mockResolvedValueOnce(new Response(needs)).mockResolvedValueOnce(Response.json(ready))
    .mockResolvedValueOnce(new Response(needs)).mockResolvedValueOnce(new Response("<title>Access denied</title>"));
  expect(await settle(search("hamburg"))).toBeInstanceOf(Error);
  expect(await settle(search("hamburg"))).toBeInstanceOf(Error);
});
const list = '<div data-multihotelavail-hotel-id="42"><a href="/property/a">A</a></div><div data-multihotelavail-hotel-id="43"></div>';
const job = { jid: "a", hotel_id: "42" };
const other = { jid: "b", hotel_id: "43" };
const priced = { ...job, done: true, html: '<div class="multi-hotel-avail-rates__room-name">Double</div><div class="multi-hotel-avail-rates__price">DKK 7900</div>' };
function rates(items: unknown[]) {
  request.mockResolvedValueOnce(Response.json(ready)).mockResolvedValueOnce(new Response(list))
    .mockResolvedValueOnce(Response.json({ items }));
}

it.each(["EUR 7900", "7900", "DKK 7900 EUR", "DKK 79.00"])("rejects ambiguous or non-DKK rate %s", async label => {
  rates([{ ...priced, html: priced.html.replace("DKK 7900", label) }]);
  expect(await settle(search())).toBeInstanceOf(Error);
});

it("uses prices already returned at job creation without another poll", async () => {
  rates([priced]);
  expect(await settle(search())).toMatchObject([{ hotel: "A", totalDkk: 7900 }]);
  expect(request).toHaveBeenCalledTimes(3);
});

it("retains completed prices when the next poll is blocked", async () => {
  rates([job, other]);
  request.mockResolvedValueOnce(Response.json({ items: [priced] })).mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect(await settle(search())).toMatchObject([{ totalDkk: 7900 }]);
  expect(request).toHaveBeenCalledTimes(5);
  expect(new URL(String(request.mock.calls[4][0])).searchParams.get("jid")).toBe("b");
});

it("reports stuck or malformed jobs but accepts completed jobs without rates", async () => {
  rates([job]);
  request.mockImplementation(async () => Response.json({ items: [job] }));
  const start = Date.now();
  expect(await settle(search())).toBeInstanceOf(Error);
  expect(Date.now() - start).toBeLessThanOrEqual(25000);
  rates([{ ...priced, html: "<div>error</div>" }]);
  expect(await settle(search())).toBeInstanceOf(Error);
  rates([{ ...job, done: true, html: null }]);
  expect(await settle(search())).toEqual([]);
});

it("shares a deadline across pending parent, list and slow rate reads", async () => {
  const start = Date.now();
  request.mockImplementation(async (url, init) => {
    const u = new URL(String(url));
    if (u.pathname === "/search/") return new Response(list);
    if (u.searchParams.get("t") === "1") return Response.json(pending);
    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(Response.json({ items: [job] })), 7000);
      init?.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new Error("aborted")); });
    });
  });
  expect(await settle(search())).toBeInstanceOf(Error);
  expect(Date.now() - start).toBeLessThanOrEqual(25000);
  expect(request.mock.calls.at(-1)?.[1]?.signal?.aborted).toBe(true);
});
it.each([403, 429, 200])("route returns 502 on refusal (%i) and parks other cities during Retry-After", async status => {
  vi.stubEnv("NODE_ENV", "development");
  try {
    const { POST } = await import("../app/api/sunset-prices/route");
    const lookup = (cityKey: string) => POST(new Request("http://localhost/api/sunset-prices", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ cityKey, lang: "da", dateMode: "fixed", departureDate: stay.from, returnDate: stay.to,
        fromAirportCode: "CPH", destinationQuery: cityKey, travelersAdults: 2, rooms: 1,
        travelTypes: ["City break"], budgetBasisFlightHotelDKK: 10000, wishes: {} }),
    }));
    request.mockResolvedValueOnce(new Response(status === 200 ? '{"message":"stop","bot":1}' : "blocked",
      { status, headers: { "retry-after": "1200" } })).mockResolvedValueOnce(new Response(card));
    expect((await lookup("lisbon")).status).toBe(502);
    await vi.advanceTimersByTimeAsync(1000000);
    expect((await lookup("hamburg")).status).toBe(429);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200001);
    expect((await lookup("hamburg")).status).toBe(200);
    expect((await lookup("hamburg")).status).toBe(200);
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllEnvs();
  }
});
it("does not return an empty Hamburg list as final after pending parent polls", async () => {
  request.mockResolvedValueOnce(new Response(needs)).mockImplementation(async url => String(url).includes("/check/")
    ? Response.json(pending) : new Response('<div class="js-hotellist-hotels"></div>'));
  expect(await settle(search("hamburg"))).toBeInstanceOf(Error);
});

it("uses readable inline offers even when a pending marker remains", async () => {
  request.mockResolvedValueOnce(new Response(card + needs));
  expect(await settle(search("hamburg"))).toMatchObject([{ totalDkk: 7900 }]);
  expect(request).toHaveBeenCalledTimes(1);
});

it("does not treat an unfinished rate start with no jobs as a completed search", async () => {
  rates([]);
  expect(await settle(search())).toBeInstanceOf(Error);
});

it("blocks a second direct search after an HTML rate limit", async () => {
  request.mockResolvedValueOnce(new Response("Rate limit exceeded")).mockResolvedValueOnce(new Response(card));
  expect(await settle(search("hamburg"))).toBeInstanceOf(Error);
  expect(await settle(search("hamburg"))).toBeInstanceOf(Error);
  expect(request).toHaveBeenCalledTimes(1);
});
it("reports invalid JSON and failed HTML reads without backoff", async () => {
  request.mockResolvedValueOnce(new Response("not json")).mockResolvedValueOnce(new Response("error", { status: 503 }));
  expect(await settle(search())).toBeInstanceOf(Error);
  expect(await settle(search("hamburg"))).toBeInstanceOf(Error);
  expect(request).toHaveBeenCalledTimes(2);
});

it("does not keep polling a malformed rate job", async () => {
  rates([job]);
  request.mockImplementation(async () => Response.json({ items: [{ done: true }] }));
  expect(await settle(search())).toBeInstanceOf(Error);
  expect(request).toHaveBeenCalledTimes(4);
});
