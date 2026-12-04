// StayAPI free tier: 50 free requests on signup, no credit card.
// Docs: https://stayapi.com/blog/free-hotel-api
// Endpoint: GET https://api.stayapi.com/v1/booking/hotel/prices?hotel_id=XXX&check_in=YYYY-MM-DD&check_out=YYYY-MM-DD
// Requires hotel_id from a partner; we also support a search endpoint if available.

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";

export class StayApiAdapter implements HotelAdapter {
  readonly kind = "api" as const;
  readonly name = "stayapi";

  private baseUrl = "https://api.stayapi.com/v1/booking/hotel/prices";

  async searchHotels(input: {
    destinationId?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
    if (!env.stayApiKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    // StayAPI needs a concrete hotel_id; our destinationId is internal.
    // If we don't have a mapped hotel id, return empty (scraper/mock will fill in).
    const hotelId = input.destinationId ?? "";
    if (!hotelId || hotelId.length < 2) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no hotel id" };
    }

    const key = cacheKey("stayapi", hotelId, input.checkInDate, input.checkOutDate);
    const cached = cache.get<SearchResult<HotelOffer>>(key);
    if (cached) return cached;

    try {
      const url = new URL(this.baseUrl);
      url.searchParams.set("hotel_id", hotelId);
      url.searchParams.set("check_in", input.checkInDate);
      url.searchParams.set("check_out", input.checkOutDate);

      const res = await fetch(url.toString(), {
        headers: {
          "x-api-key": env.stayApiKey,
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        const err = `StayAPI HTTP ${res.status}`;
        return { items: [], source: "api", adapter: this.name, usedMock: false, error: err };
      }

      const data = await res.json();
      const hotels: Record<string, unknown>[] = Array.isArray(data) ? data : [data].filter(Boolean);

      const normalized: HotelOffer[] = hotels.map((h: Record<string, unknown>) => ({
        id: `sa_${String(h.hotel_id ?? hotelId)}_${input.checkInDate}`,
        destinationId: input.destinationId ?? hotelId,
        name: String(h.name ?? "Hotel"),
        areaLabel: String(h.area ?? ""),
        pool: Boolean(h.pool ?? false),
        beachDistanceKm: (h.beach_distance_km as number | null) ?? null,
        rating: typeof h.rating === "number" ? h.rating : 0,
        reviewCount: typeof h.review_count === "number" ? h.review_count : 0,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        priceBasisDKKPerRoom: typeof h.price === "number" ? h.price : 0,
        bookingUrl: String(h.booking_url ?? ""),
        cityTaxDKKPerPerson: (h.city_tax as number | null) ?? null,
      }));

      const result: SearchResult<HotelOffer> = {
        items: normalized,
        source: "api",
        adapter: this.name,
        usedMock: false,
      };
      cache.set(key, result, env.cacheTtlSeconds);
      return result;
    } catch (e: unknown) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
}
