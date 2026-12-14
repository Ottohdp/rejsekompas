import { afterEach, expect, it, vi } from "vitest";
import { parseStay } from "./lisbonHotel";
import { defaultFormValues } from "@/components/search/defaults";

const input = { ...defaultFormValues, destinationQuery: "Lissabon", rooms: 2, travelersAdults: 3 };
// Reduced public result markup. Neither the old price nor the cart total is a rate.
const html = `<title>INT Lisboa Suites MÃE - Official Website</title>
<input id="SiteHeader:codice" value="787593">Amount 0.00 €<b class="Green">1,324.00</b>
<div class="RoomSection">Not refundable: The booking is not refundable
<h1>2x  Double Private Bathroom Double deluxe room in the center of Lisbon</h1>
<div class="arrival">Check in 10 Feb 2027</div><div class="departure">Check out 17 Feb 2027</div>
<div title="Room only no refundable"></div>
<div class="PriceDetail"><div class="old">€1471,00</div><div class="price">€1324<sup>,00</sup></div>
<p>Tourist Tax84.00 EUR</p><p>7 Nights</p><p>3 Adults</p></div>Book together</div>`;

it("reads the group stay once, keeping the local tax separate", () => {
  expect(parseStay(html, input)).toEqual({ amountEUR: 1324, taxEUR: 84, nights: 7 });
});

it.each([
  ["787593", "12"], ["INT Lisboa", "Other"], ["10 Feb", "11 Feb"], ["17 Feb", "18 Feb"],
  ["7 Nights", "1 Night"], ["3 Adults", "4 Adults"], ["2x ", "3x "], ["Book together", ""],
  ["€1324", "€0"], ["1,324.00", "662.00"], ["84.00 EUR", "84.00 USD"],
  ["Room only no refundable", "Breakfast"], ["€1324", "€1324,00</div><div class='price'>€662"],
])("rejects mismatched evidence: %s", (before, after) => {
  expect(parseStay(html.replace(before, after), input)).toBeNull();
});

it("does not infer two rooms from a per-room amount", () => {
  expect(parseStay(html, { ...input, rooms: 1 })).toBeNull();
  expect(parseStay(html + html, input)).toBeNull();
});

import { POST } from "@/app/api/hotel-example/route";
const post = (changes = {}) => POST(new Request("http://localhost/api/hotel-example", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...input, ...changes }),
}));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("uses only the official hotel page on explicit local Lisbon searches, caching matching queries", async () => {
  const fetchHotel = vi.fn(async () => new Response(html));
  vi.stubGlobal("fetch", fetchHotel);
  expect((await post()).status).toBe(404);
  vi.stubEnv("NODE_ENV", "development");
  for (const changes of [{ destinationQuery: "Lis" }, { destinationId: "majorca" }, { dateMode: "flex" }, { rooms: 1 }]) {
    expect((await post(changes)).status).toBe(400);
  }
  expect(fetchHotel).not.toHaveBeenCalled();
  const [a,b] = await Promise.all([post(), post()]);
  const data = await a.json();
  expect(data).toMatchObject({ stay: { amountEUR: 1324, taxEUR: 84 }, source: "https://book.octorate.com/octobook/site/reservation/result.xhtml?lang=en&codice=787593&checkin=2027-02-10&checkout=2027-02-17&pax=3&children=0" });
  expect(await b.json()).toEqual(data);
  expect(fetchHotel).toHaveBeenCalledTimes(1);
  expect(fetchHotel).toHaveBeenCalledWith(data.source, expect.objectContaining({ redirect: "error" }));
  expect((await (await post({ travelersAdults: 4 })).json()).stay).toBeNull();
});

it("stops on HTTP failure without disclosing error bodies", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const fetchHotel = vi.fn(async () => new Response("secret", { status: 429 }));
  vi.stubGlobal("fetch", fetchHotel);
  for (const returnDate of ["2027-02-18", "2027-02-19"]) {
    const response = await post({ returnDate });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
  }
  expect(fetchHotel).toHaveBeenCalledTimes(1);
});
