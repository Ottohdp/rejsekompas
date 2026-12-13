// Abstract base for all data adapters.
// Each adapter converts its native response into our canonical FlightOffer / HotelOffer shapes.

export type DataSourceKind = "api" | "scraping" | "mock";

export interface FlightAdapter {
  readonly kind: DataSourceKind;
  readonly name: string;

  searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
    adults?: number;
  }): Promise<SearchResult<FlightOffer>>;
}

export interface HotelAdapter {
  readonly kind: DataSourceKind;
  readonly name: string;

  searchHotels(input: {
    destinationId?: string | null;
    /** Human destination name (e.g. "Gran Canaria") — some APIs resolve by name, not code. */
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
    adults?: number;
    rooms?: number;
  }): Promise<SearchResult<HotelOffer>>;
}

export interface SearchResult<T> {
  items: T[];
  source: DataSourceKind;
  adapter: string;
  usedMock: boolean;
  error?: string;
  /** Every adapter the failover chain tried, in order, with the outcome. */
  attempts?: import("@/lib/adapters/failover").AdapterAttempt[];
}

export type FlightOffer = import("@/lib/types").FlightOffer;
export type HotelOffer = import("@/lib/types").HotelOffer;
