// Manager that tries flight adapters in order, with failover:
//   Ktemia → Google Flights (cached scrape) → AviationStack → FlightAPI → mock (always last)
//
// Google Flights sits between the APIs and mock because it serves a local
// cache file — no network, no quota, so it can never trip bot-detection.
//
// See ../failover for error classification, cooldowns and priority overrides.
import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { AdapterChain, resolveAdapterOrder } from "@/lib/adapters/failover";
import { AviationStackAdapter } from "@/lib/adapters/flight/aviationstack";
import { FlightApiAdapter } from "@/lib/adapters/flight/flightapi";
import { KtemiaFlightAdapter } from "@/lib/adapters/flight/ktemia";
import { GoogleFlightsAdapter } from "@/lib/adapters/flight/googleFlights";
import { mockFlightOffers } from "@/lib/mockOffers";
import { env } from "@/lib/config";
import { TravelSearchInput } from "@/lib/types";

export type FlightSearchInput = {
  fromAirportCode: string;
  departDate: string;
  returnDate: string;
  destinationId?: string | null;
  adults?: number;
};

export class FlightAdapterManager {
  private chain: AdapterChain<FlightAdapter, FlightSearchInput, FlightOffer>;

  constructor() {
    // Ktemia: unified travel API (flights + hotels), try first for both
    const registered: FlightAdapter[] = [];
    if (env.ktemiaKey) registered.push(new KtemiaFlightAdapter());
    // Cached scrape: always registered, costs nothing when the file is missing.
    registered.push(new GoogleFlightsAdapter());
    if (env.aviationStackKey) registered.push(new AviationStackAdapter());
    if (env.flightApiKey) registered.push(new FlightApiAdapter());
    registered.push(new MockFlightAdapter());

    this.chain = new AdapterChain<FlightAdapter, FlightSearchInput, FlightOffer>({
      label: "flights",
      adapters: resolveAdapterOrder(registered, env.adapterOrderFlights),
      call: (adapter, input) => adapter.searchFlights(input),
      isValidItem: ({ priceBasisDKKPerAdult: price }) => Number.isFinite(price) && price > 0,
      cooldownSeconds: env.fallbackCooldownSeconds,
    });
  }

  /** Adapter names in the order they will be tried. */
  order(): string[] {
    return this.chain.order();
  }

  /** Adapters currently parked after a failure, with the remaining cooldown. */
  parked() {
    return this.chain.parked();
  }

  /** Drop all cooldowns (used by tests and an explicit manual retry). */
  reset(): void {
    this.chain.reset();
  }

  async searchFlights(input: FlightSearchInput): Promise<SearchResult<FlightOffer>> {
    const { result } = await this.chain.run(input);
    return result;
  }
}

// Mock adapter that reuses existing mockOffers logic
class MockFlightAdapter implements FlightAdapter {
  readonly kind = "mock" as const;
  readonly name = "mock";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
    adults?: number;
  }): Promise<SearchResult<FlightOffer>> {
    // Build a TravelSearchInput-compatible object for mockFlightOffers
    const searchInput: TravelSearchInput = {
      lang: "da",
      dateMode: "fixed",
      departureDate: input.departDate,
      returnDate: input.returnDate,
      fromAirportCode: input.fromAirportCode,
      destinationQuery: input.destinationId ?? "",
      travelersAdults: 1,
      rooms: 1,
      budgetBasisFlightHotelDKK: 999999,
      travelTypes: ["Strand/sol"],
      wishes: {},
      hotelDirectMatchStrict: true,
    };

    const flights = mockFlightOffers(searchInput);

    return {
      items: flights,
      source: "mock",
      adapter: "mock",
      usedMock: true,
    };
  }
}

export const flightManager = new FlightAdapterManager();
