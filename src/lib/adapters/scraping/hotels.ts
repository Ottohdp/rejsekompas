// Trip.com hotel adapter backed by the local Trip.com scraper service
// (http://localhost:8000). Only active when ENABLE_SCRAPING=true.
//
// The scraper's /hotels/search endpoint takes `destination` (a Trip.com city
// id), `check_in`, `check_out`, `adults` and `rooms`, and returns hotel cards
// with an embedded `room.price` block in USD. We map that onto the canonical
// HotelOffer shape and convert USD -> DKK at a fixed rate.
//
// Fallback chain when the service is down: empty result + error string, so
// the hotel manager can fall through to the next adapter.

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";

type RoomPrice = {
  amount?: number | null;
  currency?: string | null;
  display?: string | null;
  total?: number | null;
  taxes_and_fees?: number | null;
  explanation?: string | null;
};

type Room = {
  id?: number | null;
  name?: string | null;
  price?: RoomPrice | null;
  tags?: {
    advantages?: string[];
    promotions?: string[];
    discounts?: string[];
    highlights?: string[];
  } | null;
};

type HotelResult = {
  id?: number | null;
  name?: string | null;
  english_name?: string | null;
  link?: string | null;
  star?: number | null;
  rating?: {
    score?: number | null;
    max?: number | null;
    review_count?: number | null;
    label?: string | null;
    summary_sentence?: string | null;
    highlights?: string[];
  } | null;
  location?: {
    city?: string | null;
    country?: string | null;
    description?: string | null;
  } | null;
  highlights?: string[];
  room?: Room | null;
  tags?: unknown;
};

type HotelsResponse = {
  results?: HotelResult[];
  currency?: string;
  check_in?: string;
  check_out?: string;
  nights?: number;
  adults?: number;
  rooms?: number;
};

const USD_TO_DKK = 7.0;
const SERVICE_BASE = "http://localhost:8000";
const SEARCH_TIMEOUT_MS = 20000;

export class TripComHotelScraper implements HotelAdapter {
  readonly kind = "scraping" as const;
  readonly name = "trip-com-hotel-scraper";

  async searchHotels(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
    if (!env.enableScraping) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "scraping disabled",
      };
    }

    const { destinationId, destinationName, checkInDate, checkOutDate } = input;
    const cityId = await this.resolveCityId(destinationId ?? destinationName ?? null);
    if (!cityId) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: `could not resolve a Trip.com city id for "${destinationId ?? destinationName ?? ""}"`,
      };
    }

    let data: HotelsResponse;
    try {
      data = await this.fetchHotels(cityId, checkInDate, checkOutDate);
    } catch (e: unknown) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }

    const results = data.results ?? [];
    if (results.length === 0) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "Trip.com hotel search returned no results",
      };
    }

    const items: HotelOffer[] = [];
    for (const hotel of results) {
      const offer = this.toHotelOffer(hotel, cityId, checkInDate, checkOutDate);
      if (offer) items.push(offer);
    }

    if (items.length === 0) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "no hotels with a valid price in the Trip.com response",
      };
    }

    items.sort((a, b) => a.priceBasisDKKPerRoom - b.priceBasisDKKPerRoom);

    return {
      items,
      source: "scraping",
      adapter: this.name,
      usedMock: false,
    };
  }

  /** Resolve a destination name / city / Trip.com city id to a city id. */
  private async resolveCityId(destination: string | null | undefined): Promise<string | null> {
    const raw = (destination ?? "").trim();
    if (!raw) return null;
    if (/^\d+$/.test(raw)) return raw;

    try {
      const res = await fetch(
        `${SERVICE_BASE}/destinations/search?query=${encodeURIComponent(raw)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        results?: Array<{ id?: number | string | null }>;
      };
      const first = data.results?.[0];
      const id = first?.id;
      return id != null ? String(id) : null;
    } catch {
      return null;
    }
  }

  /** Fetch the hotel list for a city + date range from the local service. */
  private async fetchHotels(
    cityId: string,
    checkIn: string,
    checkOut: string
  ): Promise<HotelsResponse> {
    const params = new URLSearchParams({
      destination: cityId,
      check_in: checkIn,
      check_out: checkOut,
      adults: "2",
      rooms: "1",
    });
    const url = `${SERVICE_BASE}/hotels/search?${params.toString()}`;

    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS) });
    } catch (e: unknown) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        throw new Error("Trip.com hotel scraper service timeout");
      }
      throw new Error("Trip.com hotel scraper service unavailable");
    }

    if (!res.ok) {
      throw new Error(`Trip.com hotel scraper returned HTTP ${res.status}`);
    }

    return (await res.json()) as HotelsResponse;
  }

  /** Map one Trip.com hotel card onto the canonical HotelOffer shape. */
  private toHotelOffer(
    hotel: HotelResult,
    cityId: string,
    checkInDate: string,
    checkOutDate: string
  ): HotelOffer | null {
    const price = hotel.room?.price;
    const amount = price?.amount ?? price?.total ?? null;
    if (amount == null || !Number.isFinite(amount) || amount <= 0) return null;
    if (price?.currency && price.currency !== "USD") return null;

    const name = hotel.english_name ?? hotel.name ?? "";
    if (!name) return null;

    const rating = hotel.rating ?? {};
    const score = rating.score ?? 0;
    const reviewCount = rating.review_count ?? 0;

    // Pool detection: Trip.com exposes amenity/description text, not a boolean.
    const haystack = [
      rating.summary_sentence ?? "",
      ...(hotel.highlights ?? []),
      ...(rating.highlights ?? []),
      hotel.location?.description ?? "",
    ]
      .join(" ")
      .toLowerCase();
    const pool = /pool|swimming/.test(haystack);

    const priceDKK = Math.round(amount * USD_TO_DKK);

    return {
      id: `trip_${hotel.id ?? name.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_${checkInDate}`,
      destinationId: cityId,
      name,
      areaLabel: hotel.location?.city ?? hotel.location?.description ?? "",
      pool,
      beachDistanceKm: null,
      rating: score,
      reviewCount,
      checkInDate,
      checkOutDate,
      priceBasisDKKPerRoom: priceDKK,
      bookingUrl: hotel.link ?? "",
      cityTaxDKKPerPerson: null,
    };
  }
}
