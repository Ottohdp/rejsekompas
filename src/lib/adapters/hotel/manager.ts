// Manager that tries hotel adapters in order, with failover:
//   Ktemia → StayAPI → Hotelbeds → Makcorps → mock (always last)
// StayAPI returns no offers until destinations map to verified hotel IDs.
//
// See ../failover for error classification, cooldowns and priority overrides.
import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { AdapterChain, resolveAdapterOrder } from "@/lib/adapters/failover";
import { StayApiAdapter } from "@/lib/adapters/hotel/stayapi";
import { HotelbedsAdapter } from "@/lib/adapters/hotel/hotelbeds";
import { MakcorpsAdapter } from "@/lib/adapters/hotel/makcorps";
import { KtemiaHotelAdapter } from "@/lib/adapters/hotel/ktemia";
import { mockHotelOffers } from "@/lib/mockOffers";
import { env } from "@/lib/config";
import { TravelSearchInput } from "@/lib/types";

export type HotelSearchInput = {
  destinationId?: string | null;
  /** Human destination name (e.g. "Gran Canaria") — some APIs resolve by name, not code. */
  destinationName?: string | null;
  checkInDate: string;
  checkOutDate: string;
  adults?: number;
  rooms?: number;
};

export class HotelAdapterManager {
  private chain: AdapterChain<HotelAdapter, HotelSearchInput, HotelOffer>;

  constructor() {
    // Ktemia: unified travel API (flights + hotels), try first for both
    const registered: HotelAdapter[] = [];
    if (env.ktemiaKey) registered.push(new KtemiaHotelAdapter());
    if (env.stayApiKey) registered.push(new StayApiAdapter());
    if (env.hotelbedsKey && env.hotelbedsSecret) {
      registered.push(new HotelbedsAdapter());
    }
    if (env.makcorpsKey) registered.push(new MakcorpsAdapter());
    registered.push(new MockHotelAdapter());

    this.chain = new AdapterChain<HotelAdapter, HotelSearchInput, HotelOffer>({
      label: "hotels",
      adapters: resolveAdapterOrder(registered, env.adapterOrderHotels),
      call: (adapter, input) => adapter.searchHotels(input),
      isValidItem: ({ priceBasisDKKPerRoom: price }) => Number.isFinite(price) && price > 0,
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

  async searchHotels(input: HotelSearchInput): Promise<SearchResult<HotelOffer>> {
    const { result } = await this.chain.run(input);
    return result;
  }
}

// Mock adapter that reuses existing mockOffers logic
class MockHotelAdapter implements HotelAdapter {
  readonly kind = "mock" as const;
  readonly name = "mock";

  async searchHotels(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
    adults?: number;
    rooms?: number;
  }): Promise<SearchResult<HotelOffer>> {
    // Build a TravelSearchInput-compatible object for mockHotelOffers
    const searchInput: TravelSearchInput = {
      lang: "da",
      dateMode: "fixed",
      departureDate: input.checkInDate,
      returnDate: input.checkOutDate,
      fromAirportCode: "CPH",
      destinationQuery: input.destinationId ?? "",
      travelersAdults: 1,
      rooms: 1,
      budgetBasisFlightHotelDKK: 999999,
      travelTypes: ["Strand/sol"],
      wishes: {},
      hotelDirectMatchStrict: true,
    };

    const hotels = mockHotelOffers(searchInput);

    return {
      items: hotels,
      source: "mock",
      adapter: "mock",
      usedMock: true,
    };
  }
}

export const hotelManager = new HotelAdapterManager();
