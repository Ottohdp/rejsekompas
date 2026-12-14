import { expect, it } from "vitest";
import { defaultFormValues as defaults } from "@/components/search/defaults";
import { byCity, hotels } from "./hotelCatalog";
import { readRates } from "./hotelRates";
import { hotelPage } from "./lisbonHotel";

// Live verification against the real Octorate booking engine. Run manually;
// excluded from `npm test` because it hits the network.
// These seven properties were added for sun & beach destinations.
const NEW_BEACH = ["38630", "505522", "291630", "984196", "699275", "758953", "342390"];

const stay = { departureDate: "2027-07-10", returnDate: "2027-07-17" };
const input = { ...defaults, ...stay, dateMode: "fixed" as const };

it.each(NEW_BEACH)("live: %s returns a verified stay price", async id => {
  const hotel = hotels.find(h => h.id === id)!;
  expect(hotel, `id ${id} must be in the catalog`).toBeTruthy();
  // The catalog lookup used by the API is by city, so the city must resolve too.
  expect(byCity(hotel.city).some(h => h.id === id)).toBe(true);

  const source = `${hotelPage}?${new URLSearchParams({
    lang: "en", codice: hotel.id, checkin: stay.departureDate,
    checkout: stay.returnDate, pax: "2", children: "0",
  })}`;
  const res = await fetch(source, { redirect: "manual", signal: AbortSignal.timeout(25000) });
  expect(res.status).toBe(200);
  const html = await res.text();
  expect(html).not.toMatch(/cf-turnstile|<title>Just a moment/i);

  const rate = readRates(html, input, hotel);
  console.log(id, hotel.name, "->", rate);
  expect(rate, `${hotel.name} must yield a rate`).toBeTruthy();
  expect(rate!.amountEUR).toBeGreaterThan(0);
  expect(rate!.nights).toBe(7);
}, 60_000);
