import { flightManager } from "../src/lib/adapters/flight/manager";
import { hotelManager } from "../src/lib/adapters/hotel/manager";

async function main() {
  const dep = "2026-12-06";
  const ret = "2026-12-13";

  const flights = await flightManager.searchFlights({
    fromAirportCode: "CPH",
    departDate: dep,
    returnDate: ret,
    destinationId: "gran_canaria",
    destinationQuery: "gran canaria",
    travelersAdults: 2,
    rooms: 1,
  } as any);

  const hotels = await hotelManager.searchHotels({
    destinationId: "gran_canaria",
    destinationQuery: "gran canaria",
    checkInDate: dep,
    checkOutDate: ret,
    travelersAdults: 2,
    rooms: 1,
  } as any);

  console.log("=== FLIGHTS ===");
  console.log("flights object keys:", Object.keys(flights));
  console.log("offers exists?", "offers" in flights);
  if (flights.offers) {
    console.log("count:", flights.offers.length, "source:", (flights as any).source, "error:", (flights as any).error);
    for (const f of flights.offers.slice(0, 5)) {
      console.log(`  dest=${JSON.stringify(f.destinationId)} arrive=${f.arriveDate} retArrive=${f.returnArriveDate} dep=${f.departDate} retDep=${f.returnDepartDate} airline=${f.airline} price=${f.priceBasisDKKPerAdult}`);
    }
  } else {
    console.log("flights:", JSON.stringify(flights, null, 2).slice(0, 1000));
  }

  console.log("\n=== HOTELS ===");
  console.log("hotels object keys:", Object.keys(hotels));
  console.log("offers exists?", "offers" in hotels);
  if (hotels.items) {
    console.log("count:", hotels.items.length, "source:", (hotels as any).source, "error:", (hotels as any).error);
    for (const h of hotels.items.slice(0, 5)) {
      console.log(`  dest=${JSON.stringify(h.destinationId)} in=${h.checkInDate} out=${h.checkOutDate} name=${h.name} price=${h.priceBasisDKKPerRoom}`);
    }
  } else {
    console.log("hotels:", JSON.stringify(hotels, null, 2).slice(0, 1000));
  }
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });