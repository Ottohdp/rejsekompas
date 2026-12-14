// Google Flights adapter — reads prices the scraper already cached.
//
// WHY THIS EXISTS: in 2026 there is no self-serve flight-fare API left for new
// developers (Kiwi Tequila is invite-only, Amadeus Self-Service was
// decommissioned 17.07.2026, Skyscanner is partner-only) and Ktemia's free
// quota is exhausted until 1.1.2027. scripts/google-flights-scraper.mjs
// fetches real fares from Google Flights in a real browser and stores them in
// src/data/googleFlights.json; this adapter serves that cache to the search.
//
// The cache is the contract: this adapter never touches the network, so it can
// be tried in the failover chain without risking a bot-detection block. Fresh
// data comes from running the scraper (ideally on a cron), not from a query.

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { EXTERNAL_DESTINATION_CODES } from "@/lib/mockOffers";
import { cache, cacheKey } from "@/lib/cache";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

type CachedOffer = {
  priceDkk: number;
  departTime: string | null;
  arriveTime: string | null;
  arriveDayOffset: string;
  from: string | null;
  to: string | null;
  airline: string | null;
  stops: number | null;
  durationMin: number | null;
  layovers: string[];
};

type CachedQuery = {
  from: string;
  to: string;
  depart: string;
  return: string;
  fetchedAt: string;
  source: string;
  offers: CachedOffer[];
};

type CacheFile = {
  updatedAt: string | null;
  queries: Record<string, CachedQuery>;
};

/** Cache freshness window. Google prices move; stale rows are worse than none. */
const MAX_AGE_DAYS = 7;

function dataFilePath(): string {
  // Next.js server code runs with cwd = project root in dev/prod.
  return join(process.cwd(), "src", "data", "googleFlights.json");
}

function readCache(): CacheFile {
  const p = dataFilePath();
  if (!existsSync(p)) return { updatedAt: null, queries: {} };
  try {
    return JSON.parse(readFileSync(p, "utf8")) as CacheFile;
  } catch {
    return { updatedAt: null, queries: {} };
  }
}

function daysSince(iso: string): number {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return Infinity;
  return (Date.now() - t) / 86_400_000;
}

/**
 * Google Flights only has the exact date pair the scraper fetched, so we match
 * the query by origin + destination + both dates. Any miss returns null and the
 * chain moves on to the next adapter.
 */
function findQuery(
  store: CacheFile,
  from: string,
  to: string,
  depart: string,
  ret: string
): CachedQuery | null {
  for (const q of Object.values(store.queries)) {
    if (
      q.from === from &&
      q.to === to &&
      q.depart === depart &&
      q.return === ret &&
      daysSince(q.fetchedAt) <= MAX_AGE_DAYS
    ) {
      return q;
    }
  }
  return null;
}

export class GoogleFlightsAdapter implements FlightAdapter {
  readonly kind = "scraping" as const;
  readonly name = "google-flights";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
    adults?: number;
  }): Promise<SearchResult<FlightOffer>> {
    const { fromAirportCode, departDate, returnDate, destinationId } = input;

    // We store fares by IATA code; the rest of the app passes internal ids.
    const iata = destinationId
      ? EXTERNAL_DESTINATION_CODES[destinationId]?.flight
      : undefined;
    if (!iata) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: destinationId ? "unknown destination for google flights cache" : "no destination",
      };
    }

    const key = cacheKey("gflights", fromAirportCode, iata, departDate, returnDate);
    const cached = cache.get<SearchResult<FlightOffer>>(key);
    if (cached) return cached;

    const store = readCache();
    console.log(`[gflights-server] cwd=${process.cwd()} queries=${Object.keys(store.queries).length} keys=${Object.keys(store.queries).slice(0,3).join(",")} looking=${fromAirportCode}-${iata} ${departDate}..${returnDate} destId=${destinationId ?? "-"}`);
    const query = findQuery(store, fromAirportCode, iata, departDate, returnDate);
    console.log(`[gflights-server] found=${query !== null} offers=${query?.offers.length ?? 0}`);
    if (!query) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: `cache miss: no ${fromAirportCode}-${iata} ${departDate}..${returnDate} entry (run scripts/google-flights-scraper.mjs)`,
      };
    }

    const items: FlightOffer[] = query.offers.map((o, i) => ({
      id: `gfl-${query.from}-${query.to}-${query.depart}-${i}`,
      destinationId: destinationId ?? "",
      airline: o.airline ?? "Ukendt flyselskab",
      direct: o.stops === 0,
      departAirportCode: o.from ?? fromAirportCode,
      departDate,
      arriveDate: departDate,
      returnDepartDate: returnDate,
      returnArriveDate: returnDate,
      priceBasisDKKPerAdult: o.priceDkk,
      // Google Flights has no stable deep link per result; send the user to the
      // search itself so they land on the same results we priced.
      bookingUrl:
        "https://www.google.com/travel/flights?q=" +
        encodeURIComponent(`Flights to ${iata} from ${fromAirportCode} on ${departDate} through ${returnDate}`) +
        "&curr=DKK&hl=da",
      bagageDKK: null,
      transferDKK: null,
      taxesDKK: null,
      mealsDKK: null,
    }));

    const result: SearchResult<FlightOffer> = {
      items,
      source: "scraping",
      adapter: this.name,
      usedMock: false,
    };
    // Short TTL: the scraper refreshes the file, not the query.
    cache.set(key, result, 15 * 60 * 1000);
    return result;
  }
}
