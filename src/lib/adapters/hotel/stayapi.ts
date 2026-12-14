// StayAPI's prices endpoint requires an individual hotel ID. This app only
// has destination IDs, so querying it with those would show one hotel's price as
// though it represented the whole destination. Keep the adapter inert until a
// verified destination-to-hotel mapping is available.

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";

export class StayApiAdapter implements HotelAdapter {
  readonly kind = "api" as const;
  readonly name = "stayapi";

  async searchHotels(input: Parameters<HotelAdapter["searchHotels"]>[0]): Promise<SearchResult<HotelOffer>> {
    void input; // No supported query until the provider can supply a verified offer.
    return {
      items: [],
      source: "api",
      adapter: this.name,
      usedMock: false,
      error: env.stayApiKey
        ? "no offers: StayAPI requires a mapped hotel ID; destination search is unsupported"
        : "no key",
    };
  }
}
