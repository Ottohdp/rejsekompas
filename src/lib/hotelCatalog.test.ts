import { afterEach, expect, it, vi } from "vitest";
import { hotels, byCity } from "./hotelCatalog";
import { defaultFormValues as defaults } from "@/components/search/defaults";

it("contains distinct public properties with exact destination matching", () => {
  expect(hotels.length).toBeGreaterThanOrEqual(100);
  // Thailand coverage (Fase 1.4): every Thai city has bookable properties.
  const thaiCities = ["Bangkok", "Chiang Mai", "Hua Hin", "Koh Samui", "Krabi", "Pattaya", "Phuket"];
  for (const city of thaiCities) {
    expect(byCity(city).length, city).toBeGreaterThan(0);
    expect(byCity(city).every((h) => h.country === "TH"), city).toBe(true);
  }
  expect(byCity("thailand")).toHaveLength(0); // country is not a city
  expect(new Set(hotels.map(h => h.id)).size).toBe(hotels.length);
  expect(hotels.every(h => /^\d+$/.test(h.id) && h.name && h.city && /^[A-Z]{2}$/.test(h.country))).toBe(true);
  expect(byCity(" ROMA ").length).toBeGreaterThan(20);
  expect(byCity("Rome")).toEqual(byCity("Rom"));
  expect(byCity("Ro")).toHaveLength(0);
  expect(byCity("Lisbon")[0].id).toBe("787593");
});

import { readRates } from "./hotelRates";
const property = hotels.find(h => h.id === "17009")!;
const header = `<title>Hotel Dateo Milano - Official Website</title><input id="SiteHeader:codice" value="17009">`;
// Reduced rate card from the Milan property. The nightly average is not the stay price.
const card = `<div class="HotelResults"><div class="RoomSection"><div class="RoomHeader"><h1>Double Room</h1>
<div class="arrival">Check in 10 Feb 2027</div><div class="departure">Check out 17 Feb 2027</div>
<div class="box"><strong>Price from</strong><div class="price">€571<sup>,80</sup></div>
<p>Tourist Tax53.20 EUR</p><p>7 Nights</p><p>2 Adults</p>Avg / Night €81.69</div></div>
<select><option value="1">1 Room</option></select></div></div>`;

it("selects the lowest matching stay from multiple cards, never a nightly average", () => {
  expect(readRates(header + card.replace("571", "671") + card, defaults, property)).toMatchObject({
    amountEUR: 571.80, taxEUR: 53.20, nights: 7, label: "Double Room",
  });
});

it.each([["17009", "999"], ["Hotel Dateo", "Other"], ["10 Feb", "11 Feb"], ["17 Feb", "18 Feb"],
  ["7 Nights", "6 Nights"], ["2 Adults", "1 Adult"], ["€571", "$571"], ["€571<sup>,80", "€0<sup>,00"],
  ["1 Room", "1 Bed"], ["Double Room", "Bed in Dormitory"], ["53.20 EUR", "53.20 USD"], ["81.69", "301.00"]])(
  "skips mismatched or unsafe card: %s", (a,b) => {
    expect(readRates((header + card).replace(a,b), defaults, property)).toBeNull();
  });

it("requires a joint rate for two rooms and treats omitted tax as unknown", () => {
  const group = { ...defaults, travelersAdults: 3, rooms: 2 };
  const three = card.replace("2 Adults", "3 Adults").replace("Tourist Tax53.20 EUR", "");
  expect(readRates(header + three, group, property)).toBeNull();
  const joint = three.replace("Double Room", "2x Double Room").replace("1 Room", "Book together");
  for (const unit of ["Price from", "Amount per room", "Amount per person", "Amount per night"]) {
    expect(readRates(header + joint.replace("Price from", unit), group, property)).toBeNull();
  }
  const total = joint.replace("Price from", "Amount");
  expect(readRates(header + total.replace("7 Nights", "7 Nights</p><p>Per room"), group, property)).toBeNull();
  expect(readRates(header + total, group, property)).toMatchObject({ amountEUR: 571.80, taxEUR: null });
});

// The booking engine labels the single-room selector "1 Room" on most
// properties and "1 Room/s" on others. Both are accepted; nothing else is.
it("accepts the alternate single-room label and rejects lookalikes", () => {
  expect(readRates(header + card.replace("1 Room", "1 Room/s"), defaults, property))
    .toMatchObject({ amountEUR: 571.80, nights: 7, label: "Double Room" });
  for (const label of ["1 Bed", "1 Roomx", "Rooms", "2 Room", "1 Room/s x"]) {
    expect(readRates(header + card.replace("1 Room", label), defaults, property)).toBeNull();
  }
});

import { POST } from "@/app/api/hotel-rates/route";
const post = (hotelId: string, extra = {}) => POST(new Request("http://localhost/api/hotel-rates", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ ...defaults, destinationQuery: "Milano", hotelId, ...extra }),
}));
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("validates allowlist, city, cache, pacing and a shared rate-limit pause", async () => {
  const load = vi.fn(async () => new Response(header + card));
  vi.stubGlobal("fetch", load);
  expect((await post(property.id)).status).toBe(404);
  vi.stubEnv("NODE_ENV", "development");
  vi.useFakeTimers();
  expect((await post("https://example.org")).status).toBe(400);
  expect((await post(property.id, { destinationQuery: "Rom" })).status).toBe(400);
  expect(load).not.toHaveBeenCalled();
  const one = await (await post(property.id)).json();
  expect(one.rate.amountEUR).toBe(571.80);
  expect(one.source).toContain("https://book.octorate.com/octobook/site/reservation/result.xhtml?");
  expect(await (await post(property.id)).json()).toEqual(one);
  expect((await post("995447")).status).toBe(429);
  expect(load).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(3100);
  load.mockResolvedValueOnce(new Response("denied", { status: 429 }));
  expect((await post("995447")).status).toBe(503);
  vi.advanceTimersByTime(3100);
  expect((await post("917529")).status).toBe(503);
  expect(load).toHaveBeenCalledTimes(2);
});

it("never attributes another property's cheaper alternative to the requested hotel", () => {
  const alternative = card.replace('class="HotelResults"', 'class="OtherSolution" id="head999"')
    .replace("571", "501").replace("81.69", "71.69");
  expect(readRates(header + alternative, defaults, property)).toBeNull();
  expect(readRates(header + card + alternative, defaults, property)?.amountEUR).toBe(571.80);
});
