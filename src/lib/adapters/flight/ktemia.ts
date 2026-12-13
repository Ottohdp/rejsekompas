// Ktemia travel API adapter for flights.
// Docs: https://www.ktemia.com/docs/api/flights/search/
// Token-based flow: POST /flights/search → GET /flights/search/{searchToken}

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";

export class KtemiaFlightAdapter implements FlightAdapter {
  readonly kind = "api" as const;
  readonly name = "ktemia";

  private baseUrl = "https://api.ktemia.com";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
  }): Promise<SearchResult<FlightOffer>> {
    if (!env.ktemiaKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    // Ktemia requires IATA codes for origin/destination
    const origin = input.fromAirportCode;
    const destination = input.destinationId;
    if (!origin || !destination) {
      return {
        items: [],
        source: "api",
        adapter: this.name,
        usedMock: false,
        error: "missing airport codes",
      };
    }

    const key = cacheKey(
      "ktemia-flight",
      origin,
      destination,
      input.departDate,
      input.returnDate
    );
    const cached = cache.get<SearchResult<FlightOffer>>(key);
    if (cached) return cached;

    try {
      // Step 1: Submit search request
      const searchBody = {
        origin,
        destination,
        departureDate: input.departDate,
        returnDate: input.returnDate,
        country: "DK", // Request DKK prices for Danish users
        bags: 0,
        airlines: null,
      };

      const searchRes = await fetch(`${this.baseUrl}/flights/search`, {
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
            error: `rate_limited: Ktemia search HTTP 429`,
          };
        }
        const err = `Ktemia search HTTP ${searchRes.status}`;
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

      // Step 2: Poll for results (wait 2-5 seconds for domestic, longer for long-haul)
      const results = await this.fetchFlightResults(searchToken, input.destinationId);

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

      const result: SearchResult<FlightOffer> = {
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
   * Ktemia uses a token-based async flow.
   */
  private async fetchFlightResults(
    searchToken: string,
    destinationId?: string | null
  ): Promise<FlightOffer[]> {
    const maxAttempts = 10;
    const pollInterval = 1000; // 1 second

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(`${this.baseUrl}/flights/search/${searchToken}`, {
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

        // Check if we have actual flight data
        if (data.flights && Array.isArray(data.flights) && data.flights.length > 0) {
          return this.normalizeFlights(data.flights, destinationId);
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
   * Convert Ktemia flight data to our FlightOffer format.
   * Only include actual prices from API, never estimated values.
   */
  private normalizeFlights(
    ktemiaFlights: Record<string, unknown>[],
    destinationId?: string | null
  ): FlightOffer[] {
    return ktemiaFlights
      .map((f, index): FlightOffer | null => {
        // Extract actual price from API response
        const price = f.price;
        if (
          typeof price !== "number" ||
          !Number.isFinite(price) ||
          price <= 0
        ) {
          return null; // Drop flights without valid prices
        }

        // Validate currency - only accept DKK or convert if possible
        const currency = f.currency || "DKK";
        const finalPrice =
          currency === "DKK"
            ? price
            : price; // Don't convert - mark as invalid instead of guessing

        return {
          id: `kt_${f.id || index}_${f.departureDate || "unknown"}`,
          destinationId: destinationId || "",
          airline: String(f.airline || f.carrier || "Unknown"),
          direct: Boolean(f.direct || f.nonStop || false),
          departAirportCode: String(f.origin || f.departureAirport || ""),
          arriveDate: String(f.arrivalDate || f.departureDate || ""),
          departDate: String(f.departureDate || ""),
          returnDepartDate: String(f.returnDate || ""),
          returnArriveDate: String(f.returnArrivalDate || ""),
          priceBasisDKKPerAdult: currency === "DKK" ? finalPrice : 0, // 0 = invalid price
          bookingUrl: String(f.bookingUrl || f.url || ""),
          bagageDKK: null, // Not provided by Ktemia
          transferDKK: null,
          taxesDKK: null,
          mealsDKK: null,
        };
      })
      .filter((f): f is FlightOffer => f !== null && f.priceBasisDKKPerAdult > 0);
  }
}