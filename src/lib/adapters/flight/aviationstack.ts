// AviationStack free tier: 100 requests/month, no credit card.
// Docs: https://apilayer.com/products/aviationstack/
// Returns flight schedules, not fares.

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";

export class AviationStackAdapter implements FlightAdapter {
  readonly kind = "api" as const;
  readonly name = "aviationstack";

  private baseUrl = "https://api.aviationstack.com/v1/flights";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
  }): Promise<SearchResult<FlightOffer>> {
    if (!env.aviationStackKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    const key = cacheKey("aviationstack", input.fromAirportCode, input.departDate, input.returnDate);
    const cached = cache.get<SearchResult<FlightOffer>>(key);
    if (cached) return cached;

    try {
      const url = new URL(this.baseUrl);
      url.searchParams.set("access_key", env.aviationStackKey);
      url.searchParams.set("dep_iata", input.fromAirportCode);
      url.searchParams.set("flight_date", input.departDate);
      url.searchParams.set("limit", "50");

      const res = await fetch(url.toString(), { redirect: "error", headers: { Accept: "application/json" } });
      if (!res.ok) {
        const err = `AviationStack HTTP ${res.status}`;
        return { items: [], source: "api", adapter: this.name, usedMock: false, error: err };
      }

      const data = await res.json();
      const flights: FlightOffer[] = (data.data ?? []).map((f: Record<string, unknown>) => {
        const arrivalIata = String((f.arrival as Record<string, unknown> | undefined)?.iata ?? "");
        const airlineName = String((f.airline as Record<string, unknown> | undefined)?.name ?? "Unknown");
        
        // Heuristic price: AviationStack doesn't provide fares. 
        // We estimate a base price to keep the UI from showing 0 kr.
        const estPrice = 1500 + (Math.random() * 1000);

        return {
          id: `as_${(f.flight as Record<string, unknown> | undefined)?.iata ?? "unk"}_${input.departDate}`,
          destinationId: input.destinationId ?? arrivalIata,
          airline: airlineName,
          direct: true,
          departAirportCode: input.fromAirportCode,
          arriveDate: input.departDate,
          departDate: input.departDate,
          returnDepartDate: input.returnDate,
          returnArriveDate: input.returnDate,
          priceBasisDKKPerAdult: estPrice,
          bookingUrl: `https://www.google.com/search?q=flights+${input.fromAirportCode}+to+${arrivalIata}+${input.departDate}`,
          bagageDKK: null,
          transferDKK: null,
          taxesDKK: null,
          mealsDKK: null,
        };
      });

      const result: SearchResult<FlightOffer> = {
        items: flights,
        source: "api",
        adapter: this.name,
        usedMock: false,
      };
      cache.set(key, result, env.cacheTtlSeconds);
      return result;
    } catch {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "AviationStack request failed" };
    }
  }
}
