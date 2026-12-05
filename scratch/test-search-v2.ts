import { searchTrips } from "../src/lib/searchTrips.ts";

async function main() {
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
    for (const [i, p] of result.proposals.slice(0, 3).entries()) {
      console.log(`\n=== PROPOSAL ${i + 1} ===`);
      console.log("Destination:", p.destination.nameDa, "| nights:", p.nights);
      console.log("Flight:", p.flight.airline, p.flight.direct ? "DIRECT" : "CONNECTING",
        p.flight.price, p.flight.currency, "| depart", p.flight.departDate, "-> return", p.flight.returnDate);
      console.log("Hotel:", p.hotel.name, p.hotel.price, p.hotel.currency, p.hotel.nights, "nights, score", p.hotel.reviewScore);
      console.log("Total:", p.totalBasisDKK, "DKK | Score:", p.matchScore);
      console.log("Why:", p.matchReasons.join(" / "));
      console.log("Flight link:", p.flight.bookingLinks?.[0]?.url?.slice(0, 70));
      console.log("Hotel link:", p.hotel.bookingLinks?.[0]?.url?.slice(0, 70));
    }
  }
  if (result.meta.demoNote) console.log("\nDEMO NOTE:", result.meta.demoNote);
  if (result.meta.validationWarnings?.length) console.log("WARNINGS:", result.meta.validationWarnings);
}

main().catch((e) => {
  console.error("FAILED:", e?.message ?? e);
  process.exit(1);
});