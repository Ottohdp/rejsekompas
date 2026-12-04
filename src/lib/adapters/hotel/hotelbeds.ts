// Hotelbeds free eval API: free API key + 50 requests/day test environment.
// Docs: https://developer.hotelbeds.com/documentation/getting-started/
// Auth: API Key + X-Signature (SHA256 of key + secret + timestamp)
// Test endpoint: https://api.test.hotelbeds.com/hotel-api/1.0/...

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";
import crypto from "crypto";

export class HotelbedsAdapter implements HotelAdapter {
  readonly kind = "api" as const;
  readonly name = "hotelbeds";

  private baseUrl = "https://api.test.hotelbeds.com/hotel-api/1.0";

  async searchHotels(input: {
    destinationId?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
    if (!env.hotelbedsKey || !env.hotelbedsSecret) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key/secret" };
    }

    const key = cacheKey("hotelbeds", input.destinationId ?? "", input.checkInDate, input.checkOutDate);
    const cached = cache.get<SearchResult<HotelOffer>>(key);
    if (cached) return cached;

    try {
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const signature = crypto
        .createHash("sha256")
        .update(env.hotelbedsKey + env.hotelbedsSecret + timestamp)
        .digest("hex");

      const url = new URL(`${this.baseUrl}/hotels`);
      url.searchParams.set("checkIn", input.checkInDate);
      url.searchParams.set("checkOut", input.checkOutDate);
      if (input.destinationId) url.searchParams.set("destinationCode", input.destinationId);
      url.searchParams.set("language", "da");
      url.searchParams.set("limit", "50");

      const res = await fetch(url.toString(), {
        headers: {
          "Api-Key": env.hotelbedsKey,
          "X-Signature": signature,
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        const err = `Hotelbeds HTTP ${res.status}`;
        return { items: [], source: "api", adapter: this.name, usedMock: false, error: err };
      }

      const data = await res.json();
      const items: Record<string, unknown>[] = data.hotels ?? [];

      const hotels: HotelOffer[] = items.map((h: Record<string, unknown>) => ({
        id: `hb_${String(h.code ?? "unk")}_${input.checkInDate}`,
        destinationId: input.destinationId ?? String(h.destinationCode ?? ""),
        name: String(h.name ?? "Hotel"),
        areaLabel: String(h.areaName ?? ""),
        pool: Boolean(h.pool ?? false),
        beachDistanceKm: (h.beachDistanceKm as number | null) ?? null,
        rating: typeof h.rating === "number" ? h.rating : 0,
        reviewCount: typeof h.reviews === "number" ? h.reviews : 0,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        priceBasisDKKPerRoom: typeof (h.price as Record<string, unknown> | undefined)?.average === "number"
          ? ((h.price as Record<string, unknown>).average as number)
          : 0,
        bookingUrl: `https://www.hotelbeds.com/hotel/${String(h.code ?? "")}`,
        cityTaxDKKPerPerson: ((h.taxes as Record<string, unknown> | undefined)?.perPerson as number | null) ?? null,
      }));

      const result: SearchResult<HotelOffer> = {
        items: hotels,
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
