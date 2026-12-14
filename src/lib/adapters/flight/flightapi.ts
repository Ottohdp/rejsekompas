// FlightAPI free tier: 20-30 free credits on signup, no credit card.
// Docs: https://www.flightapi.io/
// Endpoint: GET https://api.flightapi.io/trackbyroute/{api_key}?date=YYYYMMDD&airport1=XXX&airport2=YYY
// Returns fare + booking links. Good for price data.

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";
import { EXTERNAL_DESTINATION_CODES } from "@/lib/mockOffers";

export class FlightApiAdapter implements FlightAdapter {
  readonly kind = "api" as const;
  readonly name = "flightapi";

  private baseUrl = "https://api.flightapi.io";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
  }): Promise<SearchResult<FlightOffer>> {
    if (!env.flightApiKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    // FlightAPI trackbyroute expects a specific destination airport code,
    // but our input only has destinationId (internal id like "phuket"). Map it
    // to IATA via EXTERNAL_DESTINATION_CODES. If destinationId is already a
    // 3-letter IATA code (as in some tests), use it directly.
    let destCode: string | undefined;
    if (input.destinationId && /^[A-Z]{3}$/.test(input.destinationId)) {
      destCode = input.destinationId;
    } else {
      destCode = input.destinationId
        ? EXTERNAL_DESTINATION_CODES[input.destinationId]?.flight
        : undefined;
    }
    if (!destCode || destCode.length < 2) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no destination code" };
    }

    const key = cacheKey("flightapi", input.fromAirportCode, destCode, input.departDate);
    const cached = cache.get<SearchResult<FlightOffer>>(key);
    if (cached) return cached;

    try {
      const date = input.departDate.replace(/-/g, "");
      const url = `${this.baseUrl}/trackbyroute/${env.flightApiKey}?date=${date}&airport1=${input.fromAirportCode}&airport2=${destCode}`;

      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) {
        const err = `FlightAPI HTTP ${res.status}`;
        return { items: [], source: "api", adapter: this.name, usedMock: false, error: err };
      }

      const data = await res.json();
      const items: Record<string, unknown>[] = Array.isArray(data) ? data : (data.data ?? []);

      const flights: FlightOffer[] = items.map((f: Record<string, unknown>, i: number) => ({
        id: `fa_${i}_${input.departDate}`,
        destinationId: input.destinationId ?? destCode,
        airline: String(f.airline ?? "Unknown"),
        direct: Boolean(f.direct ?? false),
        departAirportCode: input.fromAirportCode,
        arriveDate: input.departDate,
        departDate: input.departDate,
        returnDepartDate: input.returnDate,
        returnArriveDate: input.returnDate,
        priceBasisDKKPerAdult: typeof f.price === "number" ? f.price : 0,
        bookingUrl: String(f.booking_url ?? f.url ?? ""),
        bagageDKK: (f.bagageDKK as number | null) ?? null,
        transferDKK: (f.transferDKK as number | null) ?? null,
        taxesDKK: (f.taxesDKK as number | null) ?? null,
        mealsDKK: (f.mealsDKK as number | null) ?? null,
      }));

      const result: SearchResult<FlightOffer> = {
        items: flights,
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
