import { searchTrips } from "../src/lib/searchTrips";
import type { TravelSearchInput } from "../src/lib/types";
import { listDestinations, EXTERNAL_DESTINATION_CODES } from "../src/lib/mockOffers";

async function main() {
  const input: TravelSearchInput = {
    destinationQuery: "gran canaria",
    destinationId: "gran_canaria",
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
  
  console.log("=== Destination mapping ===");
  console.log("listDestinations:", listDestinations().map(d => d.id));
  console.log("EXTERNAL_DESTINATION_CODES:", EXTERNAL_DESTINATION_CODES);
  
  const results = await searchTrips(input);
  console.log(`Status: ${results.status}`);
  console.log(`Found ${results.proposals.length} proposals`);
  console.log(`Used adapters: flights=${results.usedAdapters.flights}, hotels=${results.usedAdapters.hotels}`);
  console.log(`Scraping: ${results.usedAdapters.scraping}, Mock: ${results.usedAdapters.mock}`);
  
  if (results.proposals.length > 0) {
    console.log("\nFirst proposal:");
    const p = results.proposals[0];
    console.log(`  DestinationId: ${p.destinationId}`);
    console.log(`  Flight: ${p.flight.airline} (${p.flight.direct ? 'direct' : 'indirect'})`);
    console.log(`  Hotel: ${p.hotel.name} (rating: ${p.hotel.rating})`);
    console.log(`  Pool: ${p.hotel.pool}`);
    console.log(`  Nights: ${p.nights}`);
    console.log(`  Total basis DKK: ${p.totalBasisDKK}`);
    console.log(`  Score: ${p.score.toFixed(3)}`);
    console.log(`  Match reasons:`, p.matchReasons);
    console.log(`  Explanation:`, p.explanation);
  } else {
    console.log("\nNo proposals generated. Let's check external codes:");
    const ext = EXTERNAL_DESTINATION_CODES["gran_canaria"];
    console.log("  Flight code:", ext.flight);
    console.log("  Hotel code:", ext.hotel);
  }
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});