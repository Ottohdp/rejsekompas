// AviationStack free tier: 100 requests/month, no credit card.
// Docs: https://apilayer.com/products/aviationstack/
// Returns flight schedules, not fares.

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";

export class AviationStackAdapter implements FlightAdapter {
  readonly kind = "api" as const;
  readonly name = "aviationstack";

  async searchFlights(input: Parameters<FlightAdapter["searchFlights"]>[0]): Promise<SearchResult<FlightOffer>> {
    void input; // No supported query until the provider can supply a verified offer.
    if (!env.aviationStackKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    // AviationStack reports schedules only, not bookable round-trip fares.
    // Do not turn those schedules into invented prices or label them as offers.
    return {
      items: [],
      source: "api",
      adapter: this.name,
      usedMock: false,
      error: "no offers: AviationStack does not provide bookable round-trip fares",
    };
  }
}
