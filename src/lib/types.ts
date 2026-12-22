export type TravelType =
  | "Strand/sol"
  | "City break"
  | "All-inclusive"
  | "Familie"
  | "Romantik";

export type WishFlags = {
  pool?: boolean;
  nearBeach?: boolean;
  directFlight?: boolean;
};

export type Destination = {
  id: string;
  nameDa: string;
  nameEn: string;
  countryDa: string;
  countryEn: string;
  // coarse beach/city tags used in scoring
  tags: Array<"beach" | "city" | "family" | "romance" | "all_inclusive">;
  // coordinates for weather lookups (Open-Meteo)
  lat: number;
  lon: number;
};

export type DateMode = "fixed" | "flex";

export type TravelSearchInput = {
  lang: "da" | "en";
  dateMode: DateMode;
  // Dates are calendar dates (YYYY-MM-DD). We treat them as local in the
  // departure airport timezone for the fixed/flex match.
  departureDate: string;
  returnDate: string;
  flexDays?: number; // used when dateMode === "flex"

  fromAirportCode: string;
  destinationQuery: string;
  destinationId?: string | null;

  travelersAdults: number;
  rooms: number;
  budgetBasisFlightHotelDKK: number;

  travelTypes: TravelType[];
  wishes: WishFlags;
  requireWishes?: boolean;

  // travel constraints
  hotelDirectMatchStrict: boolean; // always true in our current UX
};

export type QuoteProvenance = {
  provider: string;
  seller: string;
  currency: "DKK";
  groupAmountDKK: number;
  adults: number;
  rooms?: number;
  fetchedAt: number;
  status: "indicative";
};

export type FlightOffer = {
  quote?: QuoteProvenance;
  id: string;
  destinationId: string;

  airline: string;
  direct: boolean;
  stops?: number | null;

  departAirportCode: string;
  arriveDate: string; // YYYY-MM-DD
  departDate: string; // YYYY-MM-DD

  returnDepartDate: string; // YYYY-MM-DD
  returnArriveDate: string; // YYYY-MM-DD

  priceBasisDKKPerAdult: number;
  bookingUrl: string;

  // optional details
  bagageDKK?: number | null;
  transferDKK?: number | null;
  taxesDKK?: number | null;
  mealsDKK?: number | null;
};

export type HotelOffer = {
  quote?: QuoteProvenance;
  id: string;
  destinationId: string;
  name: string;
  areaLabel: string;
  pool: boolean;

  // Used for "nærhed til stranden" scoring
  beachDistanceKm?: number | null;

  rating: number; // 0-10
  reviewCount: number;

  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD

  priceBasisDKKPerRoom: number;
  bookingUrl: string;

  // optional details
  cityTaxDKKPerPerson?: number | null;
};

export type TripProposal = {
  id: string;
  priceStatus?: "demo" | "indicative";
  isDemo?: boolean; // Set on search results from the data sources used by this proposal.
  destinationId: string;
  destinationLabel: string;

  flight: FlightOffer;
  hotel: HotelOffer;

  nights: number;

  // basis price constraint is enforced
  flightBasisDKKTotal: number;
  hotelBasisDKKTotal: number;
  totalBasisDKK: number;

  // add-ons (unknown if not available)
  bagageDKKTotal?: number | null;
  transferDKKTotal?: number | null;
  mealsDKKTotal?: number | null;
  localTaxesDKKTotal?: number | null;
  // when the proposal data was fetched from the source
  fetchedAt?: number; // unix timestamp in ms when data was fetched

  // ranking
  score: number;
  matchReasons: string[];
  scoreBreakdown: {
    hotelRatingScore: number;
    reviewsScore: number;
    poolScore: number;
    nearBeachScore: number;
    directFlightScore: number;
    travelTypeScore: number;
    seasonScore: number;
    stopsScore: number;
    totalBasisDKK: number;
  };

  // weather at destination during the trip
  weather?: {
    temperatureMax: number; // °C, warmest day in period
    temperatureMin: number; // °C, coolest night in period
    precipitationSum: number; // mm, total in period
    weathercode: number; // WMO code, most frequent
    days: number;
  };

  explanation: string;
};
