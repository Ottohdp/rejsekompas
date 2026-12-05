import { searchTrips } from "../src/lib/searchTrips.ts";

const result = await searchTrips({
  destinationQuery: "gran canaria",
  dateMode: "fixed",
  departureDate: "2026-12-06",
  returnDate: "2026-12-13",
  fromAirportCode: "CPH",
  travelTypes: ["Strand/sol"],
  travelersAdults: 2,
  rooms: 1,
});

console.log("Status:", result.status);
console.log("Proposals:", result.proposals.length);
console.log("Meta:", JSON.stringify(result.meta, null, 2));
console.log("UsedAdapters:", JSON.stringify(result.usedAdapters, null, 2));
if (result.proposals.length > 0) {
  const p = result.proposals[0];
  console.log("\n=== FIRST PROPOSAL ===");
  console.log("Flight:", p.flight.airline, p.flight.direct ? "DIRECT" : "CONNECTING", p.flight.price, p.flight.currency);
  console.log("Hotel:", p.hotel.name, p.hotel.price, p.hotel.currency, p.hotel.nights, "nights");
  console.log("Total:", p.totalBasisDKK, "DKK");
  console.log("Score:", p.matchScore);
  console.log("Why:", p.matchReasons);
}
