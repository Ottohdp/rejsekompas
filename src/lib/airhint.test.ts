import { expect, it, vi } from "vitest";
import { parseMonth } from "./airhint";

const source = "https://deals.airhint.com/cheapest-deals/return/CPH/LIS/2";
// Minimal markup from the February table, without any seller redirect.
const html = `<link rel="canonical" href="${source}"><table>
<tr data-sort-price="87" data-date="2027-02-02" data-trip="return" data-price="87 €">
<td><span class="deal-listing-date-line">2 Feb</span><span class="deal-listing-date-line">13 Feb 2027</span></td>
<td><span class="deal-listing-airline-name">Ryanair</span></td>
<td><button class="dg-book" onclick="window.open(airhintBookUrl('https://book.airhint.com/book/FR/CPH/LIS/2027-02-02/2027-02-13/EUR?price=87&amp;channel=web'))">87 €</button></td></tr></table>`;

it("reads a return row without turning it into a party price or a booking link", () => {
  expect(parseMonth(html, source)).toEqual([{ depart: "2027-02-02", back: "2027-02-13", airline: "Ryanair", eur: 87 }]);
});
it.each([['87 €</button>', '18 €</button>'], ['13 Feb 2027', '14 Feb 2027'], ['price=87','price=0'], ['data-trip="return"','data-trip="oneway"'], ['CPH/LIS','CPH/PMI'], ['EUR','USD'], ['2027-02-13','2027-02-31']])("rejects mismatch: %s", (a,b) => {
  expect(parseMonth(html.replace(a,b), source)).toEqual([]);
});

import { POST } from "@/app/api/flight-examples/route";
import { defaultFormValues } from "@/components/search/defaults";
import { afterEach } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const request = (changes = {}) => new Request("http://localhost/api/flight-examples", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ ...defaultFormValues, destinationQuery: "Lissabon", ...changes }),
});
it("limits local reads, reuses the month but checks year and dates per search", async () => {
  const fetchPage = vi.fn(async () => new Response(html));
  vi.stubGlobal("fetch", fetchPage);
  expect((await POST(request())).status).toBe(404);
  vi.stubEnv("NODE_ENV", "development");
  expect((await POST(request({ destinationQuery: "Portu" }))).status).toBe(400);
  expect(fetchPage).not.toHaveBeenCalled();
  const other = await (await POST(request())).json();
  expect(other.exact).toBe(false);
  expect(other.rows).toHaveLength(1);
  const same = await (await POST(request({ departureDate: "2027-02-02", returnDate: "2027-02-13" }))).json();
  expect(same.exact).toBe(true);
  expect(same.fetchedAt).toBe(other.fetchedAt);
  expect((await (await POST(request({ departureDate: "2028-02-10", returnDate: "2028-02-17" }))).json()).rows).toEqual([]);
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(fetchPage).toHaveBeenCalledWith(source, expect.objectContaining({ redirect: "error" }));
});
it("maps hotel cities independently of demo destinations and rejects conflicting routes", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const fetchPage = vi.fn(async (url: string) => new Response(html.replaceAll("CPH/LIS", url.split("/return/")[1].slice(0,7))));
  vi.stubGlobal("fetch", fetchPage);
  for (const changes of [{ destinationQuery: "København" }, { destinationQuery: "Hamborg", destinationId: "lisbon" }, { destinationQuery: "Hamb" }]) {
    expect((await POST(request(changes))).status).toBe(400);
  }
  expect(fetchPage).not.toHaveBeenCalled();
  for (const [destinationQuery, to] of Object.entries({ Bruxelles: "BRU", Budapest: "BUD", Bukarest: "OTP", Edinburgh: "EDI", Hamborg: "HAM", København: "CPH", Ljubljana: "LJU", Verona: "VRN" })) {
    const fromAirportCode = to === "CPH" ? "AAL" : "CPH";
    const res = await POST(request({ destinationQuery, fromAirportCode, departureDate: "2027-02-02", returnDate: "2027-02-13" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ exact: true, source: source.replace("CPH/LIS", `${fromAirportCode}/${to}`) });
  }
});
it("stops after a blocked page", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const fetchPage = vi.fn(async () => new Response("blocked", { status: 403 }));
  vi.stubGlobal("fetch", fetchPage);
  for (let i=0;i<2;i++) expect((await POST(request({ destinationQuery: "Mallorca" }))).status).toBe(503);
  expect(fetchPage).toHaveBeenCalledTimes(1);
});
