import { expect, it } from "vitest";
import { defaultFormValues as defaults } from "@/components/search/defaults";
import { readRates } from "./hotelRates";
import type { Property } from "./hotelCatalog";
import type { TravelSearchInputDTO } from "./validation";

// 2027-02-10 -> 2027-02-17 is seven nights.
const stay = { departureDate: "2027-02-10", returnDate: "2027-02-17" };
const input: TravelSearchInputDTO = { ...defaults, ...stay, dateMode: "fixed" };

const hotel = {
  id: "226880", name: "Hotel Test", city: "Lisboa", code: "ht", slug: "hotel-test",
} as unknown as Property;

// Builds a minimal Octorate results page. Every field readRates checks is a
// parameter, so each test can mutate exactly the condition it cares about.
function page(opts: {
  propertyId?: string;
  title?: string;
  rooms?: string;
  roomLabel?: string;
  arrival?: string;
  departure?: string;
  price?: string;
  lines?: string[];
  scope?: string;
  group?: boolean;
  extraCards?: string[];
} = {}): string {
  const {
    propertyId = hotel.id,
    title = `${hotel.name} - Official Website`,
    rooms = `<option value="1">1 Room</option>`,
    roomLabel = "Double Private Bathroom",
    arrival = "Check in 10 Feb 2027",
    departure = "Check out 17 Feb 2027",
    price = "€450,00",
    lines = ["7 Nights", "2 Adults"],
    scope,
    group = false,
    extraCards = [],
  } = opts;

  const card = `
    <div class="RoomSection">
      <div class="RoomHeader">
        <h1>${roomLabel}</h1>
        <div class="price">${price}</div>${scope ? `<strong>${scope}</strong>` : ""}
        <div class="arrival">${arrival}</div>
        <div class="departure">${departure}</div>
        <p>${lines.join("</p><p>")}</p>
        <select>${rooms}</select>
        ${group ? "<p>Book together</p>" : ""}
      </div>
    </div>`;

  return `
    <html><head><title>${title}</title></head><body>
      <input id="SiteHeader:codice" value="${propertyId}" />
      <div class="HotelResults">${card}${extraCards.join("")}</div>
    </body></html>`;
}

it("returns the cheapest verified rate", () => {
  const rate = readRates(page(), input, hotel);
  expect(rate).toEqual({ amountEUR: 450, taxEUR: null, label: "Double Private Bathroom", nights: 7 });
});

it("returns null when the property id does not match", () => {
  expect(readRates(page({ propertyId: "999999" }), input, hotel)).toBeNull();
});

it("returns null when the title is not the official site", () => {
  expect(readRates(page({ title: `${hotel.name}` }), input, hotel)).toBeNull();
});

it("returns null when the title names a different property", () => {
  expect(readRates(page({ title: "Some Other Hotel - Official Website" }), input, hotel)).toBeNull();
});

it("returns null when the stay is not a whole number of nights", () => {
  const fractional = { ...input, returnDate: "2027-02-17T12:00:00Z" };
  expect(readRates(page(), fractional, hotel)).toBeNull();
});

it("returns null when the stay is shorter than one night", () => {
  const sameDay = { ...input, returnDate: input.departureDate };
  expect(readRates(page(), sameDay, hotel)).toBeNull();
});

it("returns null when the quoted dates disagree with the search", () => {
  expect(readRates(page({ arrival: "Check in 11 Feb 2027" }), input, hotel)).toBeNull();
  expect(readRates(page({ departure: "Check out 18 Feb 2027" }), input, hotel)).toBeNull();
});

it("returns null when the night or guest count disagrees", () => {
  expect(readRates(page({ lines: ["6 Nights", "2 Adults"] }), input, hotel)).toBeNull();
  expect(readRates(page({ lines: ["7 Nights", "1 Adult"] }), input, hotel)).toBeNull();
});

it("returns null for a dorm or shared bed", () => {
  expect(readRates(page({ roomLabel: "Dorm bed in 6-bed mixed" }), input, hotel)).toBeNull();
  expect(readRates(page({ roomLabel: "Bed in shared room" }), input, hotel)).toBeNull();
});

it("rejects a two-room stay that would be derived by multiplying", () => {
  // Two rooms need an explicit "Amount" scope and a "2x" label.
  const twoRooms: TravelSearchInputDTO = { ...input, rooms: 2 };
  expect(readRates(page({ roomLabel: "Double Private Bathroom" }), twoRooms, hotel)).toBeNull();
});

it("rejects a two-room stay priced per guest", () => {
  const twoRooms: TravelSearchInputDTO = { ...input, rooms: 2 };
  const html = page({
    roomLabel: "2x Double Private Bathroom",
    lines: ["7 Nights", "2 Adults", "Amount"],
  });
  // The scope must be exactly "Amount"; a per-guest phrasing is rejected.
  const perGuest = html.replace("Amount", "Amount per guest");
  expect(readRates(perGuest, twoRooms, hotel)).toBeNull();
});

it("rejects a single-room stay whose label multiplies the rate", () => {
  expect(readRates(page({ roomLabel: "2x Double Private Bathroom" }), input, hotel)).toBeNull();
});

it("accepts the two-room group rate when the scope is exactly Amount", () => {
  const twoRooms: TravelSearchInputDTO = { ...input, rooms: 2 };
  const rate = readRates(
    page({ roomLabel: "2x Double Private Bathroom", scope: "Amount", group: true }),
    twoRooms,
    hotel,
  );
  expect(rate?.amountEUR).toBe(450);
});

it("picks the cheapest card when several rooms are offered", () => {
  const expensive = `
    <div class="RoomSection">
      <div class="RoomHeader">
        <h1>Single Private Bathroom</h1>
        <div class="price">€900,00</div>
        <div class="arrival">Check in 10 Feb 2027</div>
        <div class="departure">Check out 17 Feb 2027</div>
        <p>7 Nights</p><p>2 Adults</p>
        <select><option value="1">1 Room</option></select>
      </div>
    </div>`;
  const rate = readRates(page({ extraCards: [expensive] }), input, hotel);
  expect(rate?.amountEUR).toBe(450);
  expect(rate?.label).toBe("Double Private Bathroom");
});

it("returns null when no card passes validation", () => {
  // A results page whose only card has an unreadable price.
  const html = `
    <html><head><title>${hotel.name} - Official Website</title></head><body>
      <input id="SiteHeader:codice" value="${hotel.id}" />
      <div class="HotelResults">
        <div class="RoomSection">
          <div class="RoomHeader">
            <h1>Double Private Bathroom</h1>
            <div class="price">not-a-price</div>
          </div>
        </div>
      </div>
    </body></html>`;
  expect(readRates(html, input, hotel)).toBeNull();
});
