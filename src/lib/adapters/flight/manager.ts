// Manager that tries flight adapters in order:
// 1. AviationStack (free, 100/mo)
// 2. FlightAPI (free, 20-30 credits)
// 3. Mock data (always available fallback)
//
import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { AviationStackAdapter } from "@/lib/adapters/flight/aviationstack";
import { FlightApiAdapter } from "@/lib/adapters/flight/flightapi";
import { KtemiaFlightAdapter } from "@/lib/adapters/flight/ktemia";
import { mockFlightOffers } from "@/lib/mockOffers";
import { env } from "@/lib/config";
import { TravelSearchInput } from "@/lib/types";
import { logger, withTimeout } from "@/lib/utils";

export class FlightAdapterManager {
  private adapters: FlightAdapter[] = [];

  constructor() {
    // Ktemia: unified travel API (flights + hotels), try first for both
    if (env.ktemiaKey) this.adapters.push(new KtemiaFlightAdapter());
    if (env.aviationStackKey) this.adapters.push(new AviationStackAdapter());
    if (env.flightApiKey) this.adapters.push(new FlightApiAdapter());
    this.adapters.push(new MockFlightAdapter());
  }

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
    adults?: number;
  }): Promise<SearchResult<FlightOffer>> {
    let lastError: string | undefined;

    for (const adapter of this.adapters) {
      try {
        // Timeout wrapper: 15s for all adapters
        const result = await withTimeout(adapter.searchFlights(input), 15000, `${adapter.name} flights`);

        const items = result.items.filter(
          ({ priceBasisDKKPerAdult: price }) => Number.isFinite(price) && price > 0
        );
        if (items.length > 0) {
          return { ...result, items };
        }
        if (result.error) lastError = result.error;
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        logger.error(`FlightAdapterManager - ${adapter.name} failed: ${msg}`);
        lastError = msg;
      }
    }

    const mockResult = await new MockFlightAdapter().searchFlights(input);
    return {
      ...mockResult,
      error: lastError ? `All adapters empty/failed. Last: ${lastError}` : undefined,
    };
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
