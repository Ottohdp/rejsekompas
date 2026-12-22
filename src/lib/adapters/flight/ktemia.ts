import { EXTERNAL_DESTINATION_CODES } from "@/lib/mockOffers";
// Ktemia travel API adapter for flights.
// Docs: https://www.ktemia.com/docs/api/flights/search/
// Token-based flow: POST /flights/search → GET /flights/results?token={searchToken}

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";
import { sameMoney, safeProviderUrl, scopeMatches } from "@/lib/quote";

/**
 * Results arrive cheapest-first; only the leading slice gets a details call to fetch
 * booking URLs. Unenriched results still carry prices but no booking link, which keeps
 * a single trip search from burning one free-tier quota call per result.
 */
const MAX_DETAIL_LOOKUPS = 10;

export class KtemiaFlightAdapter implements FlightAdapter {
  readonly kind = "api" as const;
  readonly name = "ktemia";

  private baseUrl = "https://api.ktemia.com";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
    adults?: number;
  }): Promise<SearchResult<FlightOffer>> {
    if (!env.ktemiaKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    // Ktemia requires IATA codes for origin/destination
    const origin = input.fromAirportCode;
    const destination = input.destinationId && (EXTERNAL_DESTINATION_CODES[input.destinationId]?.flight ?? input.destinationId);
    if (!origin || !destination || !/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination)) {
      return {
        items: [],
        source: "api",
        adapter: this.name,
        usedMock: false,
        error: "missing airport codes",
      };
    }

    const adultCount = input.adults && input.adults > 0 ? input.adults : 1;

    const key = cacheKey(
      "ktemia-flight",
      origin,
      destination,
      input.departDate,
      input.returnDate,
      String(adultCount)
    );
    const cached = cache.get<SearchResult<FlightOffer>>(key);
    if (cached) return cached;

    try {
      // Step 1: Submit search request
      // NOTE: per Ktemia docs, `bags` must be an object like {"checked": 1} or omitted.
      // Sending bags: 0 or airlines: null triggers INVALID_REQUEST 400.
      // Do NOT send currency field — rejected by API.
      const searchBody = {
        origin,
        destination,
        departureDate: input.departDate,
        returnDate: input.returnDate,
        country: "DK", // Request DKK prices for Danish users
        passengers: { adults: adultCount },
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
      const results = await this.fetchFlightResults(searchToken, { origin, destination, departDate: input.departDate, returnDate: input.returnDate, adults: adultCount });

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
    ctx: { origin: string; destination: string; departDate: string; returnDate: string; adults: number }
  ): Promise<FlightOffer[]> {
    const maxAttempts = 10;
    const pollInterval = 1000; // 1 second

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      // Correct endpoint per Ktemia docs: GET /flights/results?token=...
      const res = await fetch(`${this.baseUrl}/flights/results?token=${searchToken}`, {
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

      // Check if we have actual flight data
      if (data.flights && Array.isArray(data.flights) && data.flights.length > 0) {
        // Booking URLs only come from the details endpoint, which rate-limits hard
        // (429 after ~4 rapid calls, no retry-after header). Fetch one at a time and
        // stop at the first 429: the cheapest results keep their booking links, the
        // rest keep prices but no URL (the UI hides the provider link in that case).
        const fetchedAt = Date.now();
        const flights = data.flights as Record<string, unknown>[];
        const enriched: Record<string, unknown>[] = [];
        const head = flights.slice(0, MAX_DETAIL_LOOKUPS);
        let stoppedAt = head.length;
        for (let i = 0; i < head.length; i++) {
          const f = head[i];
          const flightId = String(f.id || "");
          if (!flightId) {
            enriched.push(f);
            continue;
          }
          try {
            const detailRes = await fetch(
              `${this.baseUrl}/flights/details?token=${searchToken}&resultId=${flightId}`,
              {
                headers: {
                  "X-API-Key": env.ktemiaKey!,
                  Accept: "application/json",
                },
              }
            );
            if (detailRes.status === 429) {
              // Rate-limited: keep this and every remaining flight, just without a URL.
              stoppedAt = i;
              break;
            }
            if (detailRes.ok) {
              const detailData = await detailRes.json();
              enriched.push({ ...f, _bookingOptions: detailData.resultId === flightId ? detailData.bookingOptions : undefined });
              continue;
            }
          } catch {
            // Ignore detail fetch errors, keep original
          }
          enriched.push(f);
        }
        return this.normalizeFlights([...enriched, ...flights.slice(stoppedAt)], ctx, fetchedAt);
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
   * Convert Ktemia flight data to our FlightOffer format.
   * Only include actual prices from API, never estimated values.
   * Ktemia shape: flights[] → { legs[], bookingOptions[{ price, currency, totalPrice }] }
   */
  private normalizeFlights(
    ktemiaFlights: Record<string, unknown>[],
    ctx: { origin: string; destination: string; departDate: string; returnDate: string; adults: number },
    fetchedAt: number
  ): FlightOffer[] {
    type KtemiaSegment = {
      airline?: string;
      flightNumber?: string;
      origin?: string;
      destination?: string;
      aircraft?: string;
    };
    type KtemiaLeg = {
      departure?: string;
      arrival?: string;
      stops?: number;
      segments?: KtemiaSegment[];
    };
    type KtemiaBookingOption = {
      providerCode?: string;
      price?: number;
      currency?: string;
      totalPrice?: number;
      providerUrl?: string;
    };

    return ktemiaFlights
      .map((f): FlightOffer | null => {
        // Price lives on bookingOptions — first entry is the cheapest seller.
        const bookingOptions = f.bookingOptions as KtemiaBookingOption[] | undefined;
        if (!Array.isArray(bookingOptions) || bookingOptions.length === 0) {
          return null; // Drop flights without valid prices
        }

        const bestOption = bookingOptions[0];
        const priceAmount = bestOption?.price;
        if (
          typeof priceAmount !== "number" ||
          !Number.isFinite(priceAmount) ||
          priceAmount <= 0
        ) {
          return null; // Drop flights without valid prices
        }

        // Only accept DKK — never guess a conversion.
        const currency = bestOption?.currency;
        const groupAmount = bestOption?.totalPrice;
        if (currency !== "DKK" || !bestOption.providerCode || !f.id ||
            typeof groupAmount !== "number" || !Number.isFinite(groupAmount) || groupAmount <= 0 ||
            Math.abs(groupAmount - priceAmount * ctx.adults) > ctx.adults ||
            !scopeMatches(f, { adults: ctx.adults })) return null;

        const legs = (f.legs as KtemiaLeg[] | undefined) || [];
        const outbound = legs[0];
        const inbound = legs[1];

        const firstSegment = outbound?.segments?.[0];
        const lastOutbound = outbound?.segments?.slice(-1)[0];
        const firstInbound = inbound?.segments?.[0];
        const lastInbound = inbound?.segments?.slice(-1)[0];
        const departAirportCode = String(firstSegment?.origin || "");
        const airline = String(firstSegment?.airline || "Unknown");
        const direct = (outbound?.stops ?? 1) === 0 && (!inbound || (inbound.stops ?? 1) === 0);

        // API returns ISO datetimes ("2027-02-10T13:10:00") — take the date part.
        const datePart = (iso?: string) => (iso ? iso.slice(0, 10) : "");
        const departDate = datePart(outbound?.departure);
        const arriveDate = datePart(outbound?.arrival);
        const returnDepartDate = datePart(inbound?.departure);
        const returnArriveDate = datePart(inbound?.arrival);

        if (departDate !== ctx.departDate || returnDepartDate !== ctx.returnDate ||
            departAirportCode !== ctx.origin || lastOutbound?.destination !== ctx.destination ||
            firstInbound?.origin !== ctx.destination || lastInbound?.destination !== ctx.origin ||
            !arriveDate || !returnArriveDate ||
            arriveDate < departDate || returnArriveDate < returnDepartDate) return null;

        // A price and link must refer to the same seller and amounts, never just the first detail row.
        const details = f._bookingOptions as KtemiaBookingOption[] | undefined;
        const match = Array.isArray(details) ? details.find(option =>
          option.providerCode === bestOption.providerCode && option.currency === currency &&
          sameMoney(option.price, priceAmount) && sameMoney(option.totalPrice, groupAmount)
        ) : undefined;
        const bookingUrl = safeProviderUrl(match?.providerUrl);

        return {
          id: `kt_${String(f.id || "")}`,
          destinationId: ctx.destination,
          quote: { provider: this.name, seller: bestOption.providerCode, currency, groupAmountDKK: groupAmount, adults: ctx.adults, fetchedAt, status: "indicative" },
          airline,
          direct,
          departAirportCode,
          arriveDate,
          departDate,
          returnDepartDate,
          returnArriveDate,
          priceBasisDKKPerAdult: priceAmount,
          bookingUrl,
          bagageDKK: null,
          transferDKK: null,
          taxesDKK: null,
          mealsDKK: null,
        };
      })
      .filter((f): f is FlightOffer => f !== null && f.priceBasisDKKPerAdult > 0);
  }
}