import { listDestinations, EXTERNAL_DESTINATION_CODES } from "../src/lib/mockOffers";
import { scoreAndRankTrip } from "../src/lib/scoring";
import { flightManager } from "../src/lib/adapters/flight/manager";
import { hotelManager } from "../src/lib/adapters/hotel/manager";

async function main() {
  const input = {
    destinationQuery: "gran canaria",
    destinationId: "gran_canaria",
    dateMode: "fixed",
    departureDate: "2026-12-06",
    returnDate: "2026-12-13",
    fromAirportCode: "CPH",
    travelTypes: ["Strand/sol", "Familie"],
    travelersAdults: 2,
    rooms: 1,
    budgetBasisFlightHotelDKK: 10000,
    wishes: { pool: true, nearBeach: false, directFlight: false },
    hotelDirectMatchStrict: true
  };
  
  const flightResult = await flightManager.searchFlights({
    fromAirportCode: input.fromAirportCode,
    departDate: input.departureDate,
    returnDate: input.returnDate,
    destinationId: "LPA"
  });
  console.log("Flights:", flightResult.items.length, "source:", flightResult.adapter);
  
  const hotelResult = await hotelManager.searchHotels({
    destinationId: "1269",
    destinationName: "gran canaria",
    checkInDate: input.departureDate,
    checkOutDate: input.returnDate
  });
  console.log("Hotels:", hotelResult.items.length, "source:", hotelResult.adapter);
  
  const allDestinations = listDestinations();
  const destinationCandidates = allDestinations.filter((d) => {
    const matchId = input.destinationId ? d.id === input.destinationId : true;
    return matchId;
  });
  console.log("Destinations:", destinationCandidates.length);
  
  const ranked = scoreAndRankTrip(
    input,
    destinationCandidates,
    flightResult.items,
    hotelResult.items,
    { usedMock: false }
  );
  console.log("Proposals:", ranked.proposals.length);
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});