// Ktemia travel API adapter for hotels.
// Docs: https://www.ktemia.com/docs/api/hotels/search/
// Flow: GET /hotels/locations?q=NAME → POST /hotels/search → GET /hotels/results?token={searchToken}

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";
import { sameMoney, safeProviderUrl, scopeMatches } from "@/lib/quote";

/**
 * Results arrive cheapest-first; only the leading slice gets a details call to fetch
 * booking URLs. Unenriched results still carry prices but no booking link, which keeps
 * a single trip search from burning one free-tier quota call per result.
 */
const MAX_DETAIL_LOOKUPS = 10;

export class KtemiaHotelAdapter implements HotelAdapter {
  readonly kind = "api" as const;
  readonly name = "ktemia";

  private baseUrl = "https://api.ktemia.com";

  async searchHotels(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
    adults?: number;
    rooms?: number;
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

    const adults = input.adults && input.adults > 0 ? input.adults : 1;
    const rooms = input.rooms && input.rooms > 0 ? input.rooms : 1;

    const key = cacheKey(
      "ktemia-hotel",
      destinationName.toLowerCase(),
      input.checkInDate,
      input.checkOutDate,
      String(adults),
      String(rooms)
    );
    const cached = cache.get<SearchResult<HotelOffer>>(key);
    if (cached) return cached;

    try {
      // Step 1: Resolve location ID via /hotels/locations
      const locationRes = await fetch(
        `${this.baseUrl}/hotels/locations?query=${encodeURIComponent(destinationName)}&country=DK`,
        {
          headers: {
            "X-API-Key": env.ktemiaKey,
            Accept: "application/json",
          },
        }
      );
      if (!locationRes.ok) {
        if (locationRes.status === 429) {
          return {
            items: [],
            source: "api",
            adapter: this.name,
            usedMock: false,
            error: `rate_limited: Ktemia locations HTTP 429`,
          };
        }
        const err = `Ktemia locations HTTP ${locationRes.status}`;
        return { items: [], source: "api", adapter: this.name, usedMock: false, error: err };
      }
      const locationData = await locationRes.json();
      const locations: Array<{ locationId?: string; locationType?: string }> =
        locationData.locations || [];
      const cityLocation = locations.find((loc) => loc.locationType === "city");
      const locationId = cityLocation?.locationId || locations[0]?.locationId;
      if (!locationId) {
        return {
          items: [],
          source: "api",
          adapter: this.name,
          usedMock: false,
          error: "no location",
        };
      }

      // Step 2: Submit search request with locationId
      // NOTE: body uses "checkin"/"checkout" (not checkInDate/checkOutDate)
      // Do NOT send currency field — rejected by API.
      const searchBody = {
        location: locationId,
        checkin: input.checkInDate,
        checkout: input.checkOutDate,
        adults,
        rooms,
        country: "DK",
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
        if (searchRes.status === 404) {
          return {
            items: [],
            source: "api",
            adapter: this.name,
            usedMock: false,
            error: "NO_RESULTS",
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

      // Step 3: Poll for results
      const results = await this.fetchHotelResults(searchToken, {
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        rooms,
        adults,
        destinationId: input.destinationId ?? "",
      });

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
   * Ktemia uses a token-based async flow.
   */
  private async fetchHotelResults(
    searchToken: string,
    ctx: { checkInDate: string; checkOutDate: string; rooms: number; adults: number; destinationId: string }
  ): Promise<HotelOffer[]> {
    const maxAttempts = 10;
    const pollInterval = 1000; // 1 second

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      // Correct endpoint per Ktemia docs: GET /hotels/results?token=...
      const res = await fetch(`${this.baseUrl}/hotels/results?token=${searchToken}`, {
        headers: {
          "X-API-Key": env.ktemiaKey!,
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        // Preserve polling for a pending search, but stop on explicit NO_RESULTS.
        if (res.status === 404) {
          const body = await res.json().catch(() => null);
          if (body?.error?.code === "NO_RESULTS" || body?.status === "NO_RESULTS" || body?.noResults) return [];
          await new Promise(resolve => setTimeout(resolve, pollInterval));
          continue;
        }
        throw new Error(`Results HTTP ${res.status}`);
      }

      const data = await res.json();

      // Check if we have actual hotel data
      if (data.hotels && Array.isArray(data.hotels) && data.hotels.length > 0) {
        // Booking URLs only come from the details endpoint, which rate-limits hard
        // (429 after a few rapid calls, no retry-after header). Fetch one at a time and
        // stop at the first 429: the cheapest hotels keep their booking links, the rest
        // keep prices but no URL (the UI hides the provider link in that case).
        const fetchedAt = Date.now();
        const hotels = data.hotels as Record<string, unknown>[];
        const enriched: Record<string, unknown>[] = [];
        const head = hotels.slice(0, MAX_DETAIL_LOOKUPS);
        let stoppedAt = head.length;
        for (let i = 0; i < head.length; i++) {
          const h = head[i];
          const hotelId = String(h.id || "");
          if (!hotelId) {
            enriched.push(h);
            continue;
          }
          try {
            const detailRes = await fetch(
              `${this.baseUrl}/hotels/details?token=${searchToken}&resultId=${hotelId}`,
              {
                headers: {
                  "X-API-Key": env.ktemiaKey!,
                  Accept: "application/json",
                },
              }
            );
            if (detailRes.status === 429) {
              // Rate-limited: keep this and every remaining hotel, just without a URL.
              stoppedAt = i;
              break;
            }
            if (detailRes.ok) {
              const detailData = await detailRes.json();
              enriched.push({ ...h, _bookingOptions: detailData.resultId === hotelId ? detailData.bookingOptions : undefined });
              continue;
            }
          } catch {
            // Ignore detail fetch errors, keep original
          }
          enriched.push(h);
        }
        return this.normalizeHotels(
          [...enriched, ...hotels.slice(stoppedAt)],
          ctx.checkInDate,
          ctx.checkOutDate,
          ctx.rooms,
          ctx.adults,
          ctx.destinationId,
          fetchedAt
        );
      }

      // If we have an explicit NO_RESULTS flag
      if (data.noResults || data.status === "NO_RESULTS") {
        return [];
      }

      // Still processing, wait and retry
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }

    return [];
  }

  /**
   * Convert Ktemia hotel data to our HotelOffer format.
   * Only include actual prices from API, never estimated values.
   */
  private normalizeHotels(
    ktemiaHotels: Record<string, unknown>[],
    checkInDate: string,
    checkOutDate: string,
    rooms: number,
    adults: number,
    destinationId: string,
    fetchedAt: number
  ): HotelOffer[] {
    type KtemiaBookingOption = {
      provider?: string;
      price?: { amount: number; currency?: string; formatted?: string };
      totalPrice?: { amount: number; currency?: string; formatted?: string };
      providerUrl?: string;
      rateType?: string;
    };

    return ktemiaHotels
      .map((h): HotelOffer | null => {
        // Price lives on bestOption.price.amount (before-tax whole-stay for ALL rooms/nights)
        const bestOption = h.bestOption as Record<string, unknown> | undefined;
        const priceInfo = bestOption?.price as { amount: number; currency?: string } | undefined;
        const priceAmount = priceInfo?.amount;
        if (
          typeof priceAmount !== "number" ||
          !Number.isFinite(priceAmount) ||
          priceAmount <= 0
        ) {
          return null; // Drop hotels without valid prices
        }

        // Only accept DKK — never guess a conversion.
        const currency = priceInfo?.currency;
        const seller = bestOption?.provider;
        if (currency !== "DKK" || typeof seller !== "string" || !seller || !h.id ||
            !scopeMatches(h, { checkin: checkInDate, checkout: checkOutDate, checkInDate, checkOutDate, adults, rooms })) return null;

        // Calculate per-room price: bestOption.price.amount / rooms
        // This preserves whole-stay total because scoring computes priceBasisDKKPerRoom * rooms
        const priceBasisDKKPerRoom = priceAmount / rooms;

        const amenities = (h.amenities as string[]) || [];
        const hasPool = amenities.some((a) => a.toLowerCase() === "pool");

        const location = h.location as Record<string, unknown> | undefined;
        const areaLabel = String(location?.neighborhood || location?.city || "");

        const ratingObj = h.rating as { score?: number; reviewCount?: number } | undefined;
        const rating = typeof ratingObj?.score === "number" ? ratingObj.score : 0;
        const reviewCount = typeof ratingObj?.reviewCount === "number" ? ratingObj.reviewCount : 0;

        // The API doesn't always echo occupancy/date fields; these remain search-scoped observations,
        // never a verified seller quote. A link needs matching seller, rate and amounts.
        const totalInfo = bestOption?.totalPrice as KtemiaBookingOption["totalPrice"];
        const detailOptions = h._bookingOptions as KtemiaBookingOption[] | undefined;
        const match = Array.isArray(detailOptions) ? detailOptions.find(option =>
          option.provider === seller && !!bestOption?.rateType && option.rateType === bestOption.rateType &&
          option.price?.currency === currency && sameMoney(option.price?.amount, priceAmount) &&
          totalInfo?.currency === currency && option.totalPrice?.currency === currency &&
          sameMoney(option.totalPrice?.amount, totalInfo.amount)
        ) : undefined;
        const bookingUrl = safeProviderUrl(match?.providerUrl);

        return {
          id: `kt_h_${String(h.id || "")}`,
          destinationId,
          quote: { provider: this.name, seller, currency, groupAmountDKK: priceAmount, adults, rooms, fetchedAt, status: "indicative" },
          name: String(h.name || "Unknown Hotel"),
          areaLabel,
          pool: hasPool,
          beachDistanceKm: null,
          rating,
          reviewCount,
          checkInDate,
          checkOutDate,
          priceBasisDKKPerRoom,
          bookingUrl,
          cityTaxDKKPerPerson: null,
        };
      })
      .filter((h): h is HotelOffer => h !== null && h.priceBasisDKKPerRoom > 0);
  }
}