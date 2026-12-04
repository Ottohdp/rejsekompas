import { describe, it, expect } from "vitest";
import { parsePrice, parseCityResponse } from "./makcorps";

describe("Makcorps parsePrice", () => {
  it("parses plain numbers", () => {
    expect(parsePrice(325)).toBe(325);
    expect(parsePrice(0)).toBe(0);
  });

  it("parses US-format currency strings", () => {
    expect(parsePrice("$325")).toBe(325);
    expect(parsePrice("DKK 2,405")).toBe(2405);
    expect(parsePrice("1,234.56")).toBe(1234.56);
  });

  it("parses EU-format numbers", () => {
    expect(parsePrice("1.234,56")).toBe(1234.56);
    expect(parsePrice("1.234")).toBe(1234);
    expect(parsePrice("1,5")).toBe(1.5);
    expect(parsePrice("0.5")).toBe(0.5);
  });

  it("returns null for missing or unusable values", () => {
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice(undefined)).toBeNull();
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("-")).toBeNull();
    expect(parsePrice("n/a")).toBeNull();
    expect(parsePrice("abc")).toBeNull();
  });
});

describe("Makcorps parseCityResponse", () => {
  const ctx = {
    destinationId: "GC",
    checkInDate: "2027-02-10",
    checkOutDate: "2027-02-17",
  };

  it("parses a bare array envelope", () => {
    const data = [
      { hotelId: 4232686, name: "Hilton Test", price: "DKK 1,200", rating: 8.5, count: 312 },
      { hotelId: 4232687, name: "Beach Suites", price: 950, rating: 7.9, count: 120 },
    ];
    const hotels = parseCityResponse(data, ctx);

    expect(hotels).toHaveLength(2);
    expect(hotels[0].name).toBe("Hilton Test");
    expect(hotels[0].id).toBe("mc_4232686_2027-02-10");
    expect(hotels[0].priceBasisDKKPerRoom).toBe(1200);
    expect(hotels[0].rating).toBe(8.5);
    expect(hotels[0].reviewCount).toBe(312);
    expect(hotels[0].destinationId).toBe("GC");
    expect(hotels[0].checkInDate).toBe("2027-02-10");
    expect(hotels[0].checkOutDate).toBe("2027-02-17");
    expect(hotels[1].priceBasisDKKPerRoom).toBe(950);
  });

  it("parses a {hotels:[…]} envelope", () => {
    const data = { hotels: [{ hotelId: 1, name: "A", price: 500 }] };
    const hotels = parseCityResponse(data, ctx);
    expect(hotels).toHaveLength(1);
    expect(hotels[0].priceBasisDKKPerRoom).toBe(500);
  });

  it("parses a nested {data:{hotels:[…]}} envelope", () => {
    const data = { data: { hotels: [{ hotelId: 2, name: "B", price: 700 }] } };
    const hotels = parseCityResponse(data, ctx);
    expect(hotels).toHaveLength(1);
    expect(hotels[0].priceBasisDKKPerRoom).toBe(700);
  });

  it("reads reviewCount from a nested reviews object", () => {
    const data = [{ hotelId: 3, name: "C", price: 600, reviews: { count: 42 } }];
    expect(parseCityResponse(data, ctx)[0].reviewCount).toBe(42);
  });

  it("drops hotels without a usable price or name", () => {
    const data = [
      { hotelId: 1, name: "No price", price: null },
      { hotelId: 2, name: "", price: 500 },
      { hotelId: 3, name: "OK", price: 600 },
    ];
    const hotels = parseCityResponse(data, ctx);
    expect(hotels).toHaveLength(1);
    expect(hotels[0].name).toBe("OK");
  });

  it("returns [] for an unrecognised or error shape", () => {
    expect(parseCityResponse({ message: "Limit reached. You can upgrade your plan…" }, ctx)).toEqual([]);
    expect(parseCityResponse({ success: false }, ctx)).toEqual([]);
    expect(parseCityResponse(null, ctx)).toEqual([]);
    expect(parseCityResponse(undefined, ctx)).toEqual([]);
  });
});
