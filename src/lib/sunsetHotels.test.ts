import { expect, it } from "vitest";
import {
  SUNSET_CITIES, extractNewIds, parseNewList, parseNewRate, parseOldList,
} from "./sunsetHotels";

// Old generation (Copenhagen): price leaf inside the card, name in the booking link.
const oldHtml = `<div class="js-hotellist-hotels"><ul class="hotels-list">
<li><div class="hotel">
  <div class="hotel__price"><div>starts from</div>
    <div class="hotel__price-number">19701 DKK</div>
    <div>price for 7 nights</div></div>
  <a href="https://www.copenhagen-hotel.org/en/property/manon-les-suites.html?from=2027-02-10" class="btn hotel__book-btn">Book Now</a>
  <h4><a href="https://www.copenhagen-hotel.org/en/property/manon-les-suites.html">Manon Les Suites Guldsmeden</a></h4>
</div></li>
<li><div class="hotel">
  <div class="price_and_boock-now_wrap"><span class="from"> From <i>DKK 5828</i> </span>
    <div class="price-for-night-wrap">price for 7 nights</div>
    <span class="book-btn">BOOK</span></div>
  <a href="https://www.brussels-hotel.org/en/property/brussels-hotel/rooms.html">Eurostars Avenue Louise</a>
</div></li>
</ul></div>`;

// Old generation, Danish basis label (Hamburg serves /da/).
const hamburgHtml = `<div class="js-hotellist-hotels"><ul>
<li><div class="hotel__price-number">7900 DKK</div><div>pris for 7 nætter</div>
<a href="https://www.hamburg-hotel.org/da/property/radisson-blu-20355.html">Radisson Blu Hotel, Hamburg</a></li>
</ul></div>`;

// New generation: id attribute on the card, price comes from a separate rate job.
const newListHtml = `<div class="js-hotellist-hotels"><ul>
<li class="hotel-list-wrap" data-multihotelavail-hotel-id="283693">
  <h4 class="hotel-i__title"><a class="hotel-i__link" href="https://www.edinburgh-hotel.org/en/property/grafton/rooms.html">The Grafton</a></h4>
</li>
<li class="hotel-list-wrap" data-multihotelavail-hotel-id="19647587">
  <h4 class="hotel-i__title"><a class="hotel-i__link" href="https://www.edinburgh-hotel.org/en/property/old-town/rooms.html">Old Town Hotel</a></h4>
</li>
</ul></div>`;

const newRateHtml = `<div class="multi-hotel-avail-rates">
  <div class="multi-hotel-avail-rates__room-name">Deluxe King Room</div>
  <div class="multi-hotel-avail-rates__price">DKK 12641</div>
  <div class="multi-hotel-avail-rates__text--grey">7 nights, 2 guests</div>
</div>`;

it("lists the cities that were verified live", () => {
  expect(SUNSET_CITIES.map(c => c.key)).toEqual([
    "lisbon", "verona", "edinburgh", "bucharest", "hamburg",
    "brussels", "copenhagen", "budapest", "ljubljana",
    "kefalonia", "porec", "elgouna", "phuket",
  ]);
  expect(new Set(SUNSET_CITIES.map(c => c.baseUrl)).size).toBe(SUNSET_CITIES.length);
  expect(SUNSET_CITIES.every(c => /^\d+$/.test(c.destId))).toBe(true);
});

it("reads inline prices from the old generation list", () => {
  const offers = parseOldList(oldHtml);
  expect(offers).toEqual([
    { hotel: "Manon Les Suites Guldsmeden", totalDkk: 19701, nights: 7, url: "https://www.copenhagen-hotel.org/en/property/manon-les-suites.html" },
    { hotel: "Eurostars Avenue Louise", totalDkk: 5828, nights: 7, url: "https://www.brussels-hotel.org/en/property/brussels-hotel/rooms.html" },
  ]);
});

it("reads the Danish night label", () => {
  expect(parseOldList(hamburgHtml)).toEqual([
    { hotel: "Radisson Blu Hotel, Hamburg", totalDkk: 7900, nights: 7, url: "https://www.hamburg-hotel.org/da/property/radisson-blu-20355.html" },
  ]);
});

it("never treats a booking button as the hotel name", () => {
  const offers = parseOldList(oldHtml);
  expect(offers.map(o => o.hotel)).not.toContain("Book Now");
  expect(offers.map(o => o.hotel)).not.toContain("BOOK");
});

it("rejects price markup that lost its hotel link", () => {
  const orphan = oldHtml.replace(/<h4><a href="[^"]*">Manon Les Suites Guldsmeden<\/a><\/h4>/, "")
                        .replace(/<a href="https:\/\/www\.copenhagen-hotel\.org[^"]*" class="btn hotel__book-btn">Book Now<\/a>/, "");
  expect(parseOldList(orphan).map(o => o.hotel)).not.toContain("Manon Les Suites Guldsmeden");
});

it("extracts hotel ids from the new generation list", () => {
  expect(extractNewIds(newListHtml)).toEqual(["283693", "19647587"]);
});

it("pairs new generation ids with hotel names and urls", () => {
  expect(parseNewList(newListHtml)).toEqual({
    "283693": { hotel: "The Grafton", url: "https://www.edinburgh-hotel.org/en/property/grafton/rooms.html" },
    "19647587": { hotel: "Old Town Hotel", url: "https://www.edinburgh-hotel.org/en/property/old-town/rooms.html" },
  });
});

it("reads a rate job result", () => {
  expect(parseNewRate(newRateHtml)).toEqual({
    room: "Deluxe King Room", total: "DKK 12641", basis: "7 nights, 2 guests",
  });
});

it("rejects rate markup without a price", () => {
  expect(parseNewRate(newRateHtml.replace("DKK 12641", ""))).toBeNull();
  expect(parseNewRate("<div>no rates here</div>")).toBeNull();
});

it("finds no ids in old generation markup", () => {
  expect(extractNewIds(oldHtml)).toEqual([]);
});
