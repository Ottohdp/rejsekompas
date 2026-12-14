import { expect, it } from "vitest";
import { hotelAirport } from "./hotelFlights";

it("maps the known city names to their IATA codes", () => {
  expect(hotelAirport("copenhagen")).toBe("CPH");
  expect(hotelAirport("lisbon")).toBe("LIS");
  expect(hotelAirport("verona")).toBe("VRN");
  expect(hotelAirport("edinburgh")).toBe("EDI");
});

it("accepts the alternate spellings", () => {
  expect(hotelAirport("bruxelles")).toBe("BRU");
  expect(hotelAirport("bukarest")).toBe("OTP");
  expect(hotelAirport("hamborg")).toBe("HAM");
  expect(hotelAirport("lisboa")).toBe("LIS");
  expect(hotelAirport("lissabon")).toBe("LIS");
});

it("is case insensitive and trims surrounding whitespace", () => {
  expect(hotelAirport("KØBENHAVN")).toBe("CPH");
  expect(hotelAirport("  Lisbon  ")).toBe("LIS");
  expect(hotelAirport("\tHamburg\n")).toBe("HAM");
});

it("returns undefined for an unknown city", () => {
  expect(hotelAirport("rom")).toBeUndefined();
  expect(hotelAirport("")).toBeUndefined();
  expect(hotelAirport("   ")).toBeUndefined();
});

it("does not match a partial city name", () => {
  expect(hotelAirport("kobenhavn")).toBeUndefined();
  expect(hotelAirport("lisb")).toBeUndefined();
  expect(hotelAirport("copenhag")).toBeUndefined();
});
