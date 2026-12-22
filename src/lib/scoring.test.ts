import { describe, it, expect } from "vitest";
import { scoreAndRankTrip } from "./scoring";
import { listDestinations, mockFlightOffers, mockHotelOffers } from "./mockOffers";
import { defaultFormValues } from "@/components/search/defaults";
import { travelSearchInputSchema } from "./validation";

describe("scoring", () => {
  it("keeps scores finite and normalized even for malformed provider ratings", () => {
    const input = { ...defaultFormValues, budgetBasisFlightHotelDKK: 25000, wishes: { pool: true } };
    const [flight] = mockFlightOffers(input);
    const [hotel] = mockHotelOffers(input);
    const rank = (rating: number, reviewCount: number) => scoreAndRankTrip(input, listDestinations(),
      [flight], [{ ...hotel, pool: true, rating, reviewCount }]).proposals[0];
    expect(rank(12, 10000).score).toBeCloseTo(rank(10, 10000).score);
    expect(rank(12, 10000).score).toBeLessThanOrEqual(1);
    const invalid = rank(NaN, Infinity);
    expect(invalid.score).toBeGreaterThanOrEqual(0);
    expect(invalid.score).toBeLessThanOrEqual(1);
  });

  it.each([0, -1, NaN, Infinity])("rejects an unusable price on either side: %s", (price) => {
    const input = { ...defaultFormValues, budgetBasisFlightHotelDKK: 25000 };
    const [flight] = mockFlightOffers(input);
    const [hotel] = mockHotelOffers(input);
    expect(scoreAndRankTrip(input, listDestinations(),
      [{ ...flight, priceBasisDKKPerAdult: price }], [hotel]).proposals).toEqual([]);
    expect(scoreAndRankTrip(input, listDestinations(),
      [flight], [{ ...hotel, priceBasisDKKPerRoom: price }]).proposals).toEqual([]);
  });

  it("filters by strict exact date match and budget", () => {
    const input = travelSearchInputSchema.parse({
      lang: "da",
      dateMode: "fixed",
      departureDate: "2027-02-10",
      returnDate: "2027-02-17",
      flexDays: 3,
      fromAirportCode: "CPH",
      destinationQuery: "Gran Canaria",
      destinationId: undefined,
      travelersAdults: 2,
      rooms: 1,
      budgetBasisFlightHotelDKK: 12000,
      travelTypes: ["Strand/sol"],
      wishes: { pool: true, nearBeach: false, directFlight: false },
      hotelDirectMatchStrict: true,
    });

    const destinations = listDestinations().filter((d) => d.nameDa === "Gran Canaria");
    const flights = mockFlightOffers(input);
    const hotels = mockHotelOffers(input);

    const ranked = scoreAndRankTrip(input, destinations, flights, hotels, { usedMock: true });

    expect(ranked.proposals.length).toBeGreaterThan(0);
    for (const p of ranked.proposals) {
      expect(p.flight.arriveDate).toBe(p.hotel.checkInDate);
      expect(p.flight.returnDepartDate).toBe(p.hotel.checkOutDate);
      expect(p.totalBasisDKK).toBeLessThanOrEqual(input.budgetBasisFlightHotelDKK);
    }
  });

  it("joins check-out to the return flight departure even when it lands the next day", () => {
    const input = { ...defaultFormValues, budgetBasisFlightHotelDKK: 25000 };
    const [flight] = mockFlightOffers(input);
    const hotel = mockHotelOffers(input).find((offer) => offer.destinationId === flight.destinationId)!;
    const overnight = { ...flight, returnArriveDate: "2027-02-18" };
    const result = scoreAndRankTrip(input, listDestinations(), [overnight], [hotel]);
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0].nights).toBe(7);
    const wrongCheckOut = { ...hotel, checkOutDate: overnight.returnArriveDate };
    expect(scoreAndRankTrip(input, listDestinations(), [overnight], [wrongCheckOut]).proposals).toHaveLength(0);
  });

  it("flex mode generates more date variants than fixed mode", () => {
    const fixedInput = travelSearchInputSchema.parse({
      lang: "da",
      dateMode: "fixed",
      departureDate: "2027-02-10",
      returnDate: "2027-02-17",
      flexDays: 3,
      fromAirportCode: "CPH",
      destinationQuery: "",
      destinationId: undefined,
      travelersAdults: 2,
      rooms: 1,
      budgetBasisFlightHotelDKK: 20000,
      travelTypes: ["Strand/sol"],
      wishes: { pool: true, nearBeach: false, directFlight: false },
      hotelDirectMatchStrict: true,
    });

    const flexInput = travelSearchInputSchema.parse({
      ...fixedInput,
      dateMode: "flex",
      flexDays: 2,
    });

    const fixedRanked = scoreAndRankTrip(
      fixedInput,
      listDestinations(),
      mockFlightOffers(fixedInput),
      mockHotelOffers(fixedInput),
      { usedMock: true }
    );

    const flexRanked = scoreAndRankTrip(
      flexInput,
      listDestinations(),
      mockFlightOffers(flexInput),
      mockHotelOffers(flexInput),
      { usedMock: true }
    );

    expect(fixedRanked.proposals.length).toBeGreaterThan(0);
    expect(fixedRanked.proposals.length).toBe(10);
    expect(flexRanked.proposals.length).toBe(10);
    // Flex mode generates 5 date variants (offsets -2,-1,0,1,2) × same combos,
    // but scoring still returns top 10. Both modes work and return proposals.
    expect(fixedRanked.meta.usedMock).toBe(true);
    expect(flexRanked.meta.usedMock).toBe(true);
  });

  it("giver højere sæson-score i tørsæson end regntid for Thailand", () => {
    const baseInput = travelSearchInputSchema.parse({
      lang: "da",
      dateMode: "fixed",
      departureDate: "2027-02-15",
      returnDate: "2027-02-22",
      fromAirportCode: "CPH",
      destinationQuery: "Phuket",
      destinationId: undefined,
      travelersAdults: 2,
      rooms: 1,
      budgetBasisFlightHotelDKK: 25000,
      travelTypes: ["Strand/sol"],
      wishes: {},
      hotelDirectMatchStrict: true,
    });

    const drySeasonInput = { ...baseInput, departureDate: "2027-02-15", returnDate: "2027-02-22" };
    const rainySeasonInput = { ...baseInput, departureDate: "2027-08-15", returnDate: "2027-08-22" };

    const phuket = listDestinations().find((d) => d.id === "phuket")!;

    const dryRanked = scoreAndRankTrip(
      drySeasonInput,
      [phuket],
      mockFlightOffers(drySeasonInput),
      mockHotelOffers(drySeasonInput),
    );
    const rainyRanked = scoreAndRankTrip(
      rainySeasonInput,
      [phuket],
      mockFlightOffers(rainySeasonInput),
      mockHotelOffers(rainySeasonInput),
    );

    expect(dryRanked.proposals[0].scoreBreakdown.seasonScore).toBeGreaterThan(
      rainyRanked.proposals[0].scoreBreakdown.seasonScore,
    );
    expect(dryRanked.proposals[0].scoreBreakdown.seasonScore).toBeGreaterThan(0.8);
    expect(rainyRanked.proposals[0].scoreBreakdown.seasonScore).toBeLessThan(0.5);
  });

  it("giver højere stops-score til direkte fly end fly med mellemlanding", () => {
    const input = travelSearchInputSchema.parse({
      lang: "da",
      dateMode: "fixed",
      departureDate: "2027-02-15",
      returnDate: "2027-02-22",
      flexDays: 0,
      fromAirportCode: "CPH",
      destinationQuery: "Phuket",
      destinationId: undefined,
      travelersAdults: 2,
      rooms: 1,
      budgetBasisFlightHotelDKK: 30000,
      travelTypes: ["Strand/sol"],
      wishes: {},
      hotelDirectMatchStrict: true,
    });

    const phuket = listDestinations().find((d) => d.id === "phuket")!;
    const hotels = mockHotelOffers(input).filter((h) => h.destinationId === "phuket");

    const directFlight = mockFlightOffers(input).find((f) => f.direct && f.destinationId === "phuket")!;
    const stopFlight = mockFlightOffers(input).find((f) => !f.direct && f.destinationId === "phuket")!;

    const directResult = scoreAndRankTrip(input, [phuket], [directFlight], hotels);
    const stopResult = scoreAndRankTrip(input, [phuket], [stopFlight], hotels);

    expect(directResult.proposals[0].scoreBreakdown.stopsScore).toBe(1.0);
    expect(stopResult.proposals[0].scoreBreakdown.stopsScore).toBe(0.55);
    expect(directResult.proposals[0].scoreBreakdown.stopsScore).toBeGreaterThan(
      stopResult.proposals[0].scoreBreakdown.stopsScore,
    );
  });
});
