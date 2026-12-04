import { afterEach, expect, it, vi } from "vitest";
import { AviationStackAdapter } from "./flight/aviationstack";
import { FlightAdapterManager } from "./flight/manager";
import { HotelAdapterManager } from "./hotel/manager";
import { StayApiAdapter } from "./hotel/stayapi";
import { offersForDates } from "@/lib/mockOffers";

vi.mock("@/lib/config", () => ({ env: { aviationStackKey: "fixture", stayApiKey: "fixture", enableScraping: false } }));
afterEach(() => vi.restoreAllMocks());

const depart = "2027-02-10";
const back = "2027-02-17";
const { flights, hotels } = offersForDates(depart, back, "CPH");

it("falls back when the flight provider supplies schedules without prices", async () => {
  vi.spyOn(AviationStackAdapter.prototype, "searchFlights").mockResolvedValue({
    items: [{ ...flights[0], priceBasisDKKPerAdult: 0 }], source: "api", adapter: "aviationstack", usedMock: false,
  });
  const result = await new FlightAdapterManager().searchFlights({ departDate: depart, returnDate: back, fromAirportCode: "CPH" });
  expect(result.usedMock).toBe(true);
  expect(result.items.length).toBeGreaterThan(0);
  expect(result.items.every((flight) => flight.priceBasisDKKPerAdult > 0)).toBe(true);
});

it("keeps priced hotels and discards invalid prices from the same provider", async () => {
  const priced = hotels[2];
  vi.spyOn(StayApiAdapter.prototype, "searchHotels").mockResolvedValue({
    items: [{ ...hotels[0], priceBasisDKKPerRoom: Number.NaN }, { ...hotels[1], priceBasisDKKPerRoom: -50 }, priced],
    source: "api", adapter: "stayapi", usedMock: false,
  });
  const result = await new HotelAdapterManager().searchHotels({ checkInDate: depart, checkOutDate: back });
  expect(result.usedMock).toBe(false);
  expect(result.items).toEqual([priced]);
});
