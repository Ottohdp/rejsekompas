import { searchTrips } from "../src/lib/searchTrips";
import type { TravelSearchInput } from "../src/lib/types";

async function main() {
  const input: TravelSearchInput = {
    destinationQuery: "gran canaria",
    dateMode: "fixed",
    departureDate: "2026-12-06",
    returnDate: "2026-12-13",
    fromAirportCode: "CPH",
    travelTypes: ["Strand/sol"],
    travelersAdults: 2,
    rooms: 1,
    budgetBasisFlightHotelDKK: 10000,
    wishes: { pool: true, nearBeach: false, directFlight: false },
    hotelDirectMatchStrict: true,
    lang: "da"
  };
  
  console.log("=== Running searchTrips ===");
  const results = await searchTrips(input);
  console.log(`Found ${results.proposals.length} proposals`);
  if (results.proposals.length > 0) {
    console.log("First proposal:");
    console.log(JSON.stringify(results.proposals[0], null, 2));
  }
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
