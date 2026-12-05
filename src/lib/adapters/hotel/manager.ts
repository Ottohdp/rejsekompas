// Manager that tries hotel adapters in order:
// 1. StayAPI (free, 50 requests)
// 2. Hotelbeds (free eval, 50/day)
// 3. Headless scraping (if ENABLE_SCRAPING=true)
// 4. Mock data (always available fallback)
//
import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { StayApiAdapter } from "@/lib/adapters/hotel/stayapi";
import { HotelbedsAdapter } from "@/lib/adapters/hotel/hotelbeds";
import { MakcorpsAdapter } from "@/lib/adapters/hotel/makcorps";
import { mockHotelOffers } from "@/lib/mockOffers";
import { env } from "@/lib/config";
import { TravelSearchInput } from "@/lib/types";
import { logger, withTimeout } from "@/lib/utils";

export class HotelAdapterManager {
  private adapters: HotelAdapter[] = [];
  private scrapingLoaded = false;

  constructor() {
    if (env.stayApiKey) this.adapters.push(new StayApiAdapter());
    if (env.hotelbedsKey && env.hotelbedsSecret) {
      this.adapters.push(new HotelbedsAdapter());
    }
    if (env.makcorpsKey) this.adapters.push(new MakcorpsAdapter());
    // Scraping adapter added lazily on first search if enabled
    this.adapters.push(new MockHotelAdapter());
  }

  private async ensureScrapingLoaded() {
    if (this.scrapingLoaded || !env.enableScraping) return;
    this.scrapingLoaded = true;
    try {
      const { TripComHotelScraper } = await import("@/lib/adapters/scraping/hotels");
      this.adapters.splice(this.adapters.length - 1, 0, new TripComHotelScraper());
    } catch {
      // scraping module not available
    }
  }

  async searchHotels(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
    await this.ensureScrapingLoaded();

    let lastError: string | undefined;

    for (const adapter of this.adapters) {
      try {
        // Timeout wrapper: 15s for all adapters
        const result = await withTimeout(adapter.searchHotels(input), 15000, `${adapter.name} hotels`);

        const items = result.items.filter(
          ({ priceBasisDKKPerRoom: price }) => Number.isFinite(price) && price > 0
        );
        if (items.length > 0) {
          return { ...result, items };
        }
        if (result.error) lastError = result.error;
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        logger.error(`HotelAdapterManager - ${adapter.name} failed: ${msg}`);
        lastError = msg;
      }
    }

    const mockResult = await new MockHotelAdapter().searchHotels(input);
    return {
      ...mockResult,
      error: lastError ? `All adapters empty/failed. Last: ${lastError}` : undefined,
    };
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
