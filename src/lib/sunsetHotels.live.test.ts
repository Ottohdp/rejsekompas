import { expect, it } from "vitest";
import { fetchSunsetPrices, SUNSET_CITIES } from "./sunsetHotels";

// Live verification against the real platform. Run manually; not part of `npm test`.
const stay = { from: "2027-02-10", to: "2027-02-17", adults: 2, children: 0 };
const KEYS = ["copenhagen", "brussels", "lisbon", "verona"];

it.each(KEYS)("live: %s returns priced stays", async key => {
  const city = SUNSET_CITIES.find(c => c.key === key)!;
  const offers = await fetchSunsetPrices(city, stay);
  console.log(key, JSON.stringify(offers.slice(0, 3)));
  expect(offers.length).toBeGreaterThan(0);
  for (const o of offers) {
    expect(o.totalDkk).toBeGreaterThan(0);
    expect(o.hotel.length).toBeGreaterThan(2);
    expect(o.nights).toBe(7);
  }
}, 120_000);
