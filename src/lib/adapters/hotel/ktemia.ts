// Ktemia travel API adapter for hotels.
// Docs: https://www.ktemia.com/docs/api/hotels/search/
// Token-based flow: POST /hotels/search → GET /hotels/search/{searchToken}

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";

export class KtemiaHotelAdapter implements HotelAdapter {
  readonly kind = "api" as const;
  readonly name = "ktemia";

  private baseUrl = "https://api.ktemia.com";

  async searchHotels(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
    if (!env.ktemiaKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    const destinationName = (input.destinationName ?? "").trim();
    if (!destinationName) {
      return {
        items: [],
        source: "api",
        adapter: this.name,
        usedMock: false,
        error: "no destination name",
      };
    }

    const key = cacheKey(
      "ktemia-hotel",
      destinationName.toLowerCase(),
      input.checkInDate,
      input.checkOutDate
    );
    const cached = cache.get<SearchResult<HotelOffer>>(key);
    if (cached) return cached;

    try {
      // Step 1: Submit search request
      const searchBody = {
        destination: destinationName,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        country: "DK", // Request DKK prices for Danish users
        adults: 2,
        rooms: 1,
      };

      const searchRes = await fetch(`${this.baseUrl}/hotels/search`, {
        method: "POST",
        headers: {
          "X-API-Key": env.ktemiaKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(searchBody),
      });

      if (!searchRes.ok) {
        if (searchRes.status === 429) {
          return {
            items: [],
            source: "api",
            adapter: this.name,
            usedMock: false,
            error: `rate_limited: Ktemia hotel search HTTP 429`,
          };
        }
        const err = `Ktemia hotel search HTTP ${searchRes.status}`;
        return { items: [], source: "api", adapter: this.name, usedMock: false, error: err };
      }

      const searchData = await searchRes.json();
      const searchToken = searchData.searchToken || searchData.token;

      if (!searchToken) {
        return {
          items: [],
          source: "api",
          adapter: this.name,
          usedMock: false,
          error: "no search token",
        };
      }

      // Step 2: Poll for results
      const results = await this.fetchHotelResults(searchToken);

      // Handle NO_RESULTS case
      if (results.length === 0) {
        return {
          items: [],
          source: "api",
          adapter: this.name,
          usedMock: false,
          error: "NO_RESULTS",
        };
      }

      const result: SearchResult<HotelOffer> = {
        items: results,
        source: "api",
        adapter: this.name,
        usedMock: false,
      };
      cache.set(key, result, env.cacheTtlSeconds);
      return result;
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      // Handle rate limiting
      if (message.includes("429") || message.includes("retry-after")) {
        return {
          items: [],
          source: "api",
          adapter: this.name,
          usedMock: false,
          error: `rate_limited: ${message}`,
        };
      }
      return {
        items: [],
        source: "api",
        adapter: this.name,
        usedMock: false,
        error: message,
      };
    }
  }

  /**
   * Poll the results endpoint until we get data or timeout.
   */
  private async fetchHotelResults(searchToken: string): Promise<HotelOffer[]> {
    const maxAttempts = 10;
    const pollInterval = 1000; // 1 second

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(`${this.baseUrl}/hotels/search/${searchToken}`, {
          headers: {
            "X-API-Key": env.ktemiaKey!,
            Accept: "application/json",
          },
        });

        if (!res.ok) {
          if (res.status === 404) {
            // Still processing, wait and retry
            await new Promise((resolve) => setTimeout(resolve, pollInterval));
            continue;
          }
          throw new Error(`Results HTTP ${res.status}`);
        }

        const data = await res.json();

        // Check if we have actual hotel data
        if (data.hotels && Array.isArray(data.hotels) && data.hotels.length > 0) {
          return this.normalizeHotels(data.hotels);
        }

        // If we have an explicit NO_RESULTS flag
        if (data.noResults || data.status === "NO_RESULTS") {
          return [];
        }

        // Still processing, wait and retry
        await new Promise((resolve) => setTimeout(resolve, pollInterval));
      } catch (e) {
        // If it's the last attempt, return empty array
        if (attempt === maxAttempts) {
          return [];
        }
        // Otherwise wait and retry
        await new Promise((resolve) => setTimeout(resolve, pollInterval));
      }
    }

    return [];
  }

  /**
   * Convert Ktemia hotel data to our HotelOffer format.
   * Only include actual prices from API, never estimated values.
   */
  private normalizeHotels(ktemiaHotels: Record<string, unknown>[]): HotelOffer[] {
    return ktemiaHotels
      .map((h, index): HotelOffer | null => {
        // Extract actual price from API response
        const price = h.price;
        if (
          typeof price !== "number" ||
          !Number.isFinite(price) ||
          price <= 0
        ) {
          return null; // Drop hotels without valid prices
        }

        // Validate currency - only accept DKK
        const currency = h.currency || "DKK";
        const finalPrice = currency === "DKK" ? price : 0; // 0 = invalid/unknown price

        return {
          id: `kt_h_${h.id || index}_${h.checkInDate || "unknown"}`,
          destinationId: String(h.destinationId || ""),
          name: String(h.name || h.hotelName || "Unknown Hotel"),
          areaLabel: String(h.area || h.location || ""),
          pool: Boolean(h.pool || false),
          beachDistanceKm: null,
          rating: typeof h.rating === "number" ? h.rating : 0,
          reviewCount: typeof h.reviewCount === "number" ? h.reviewCount : 0,
          checkInDate: String(h.checkInDate || ""),
          checkOutDate: String(h.checkOutDate || ""),
          priceBasisDKKPerRoom: finalPrice,
          bookingUrl: String(h.bookingUrl || h.url || ""),
          cityTaxDKKPerPerson: null,
        };
      })
      .filter((h): h is HotelOffer => h !== null && h.priceBasisDKKPerRoom > 0);
  }
}