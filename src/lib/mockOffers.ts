import { Destination, FlightOffer, HotelOffer, TravelSearchInput } from "@/lib/types";

const D: Destination[] = [
  {
    id: "gran_canaria",
    nameDa: "Gran Canaria",
    nameEn: "Gran Canaria",
    countryDa: "Spanien",
    countryEn: "Spain",
    tags: ["beach", "family"],
    lat: 27.95,
    lon: -15.58,
  },
  {
    id: "tenerife",
    nameDa: "Tenerife",
    nameEn: "Tenerife",
    countryDa: "Spanien",
    countryEn: "Spain",
    tags: ["beach", "romance"],
    lat: 28.29,
    lon: -16.63,
  },
  {
    id: "lisbon",
    nameDa: "Lissabon",
    nameEn: "Lisbon",
    countryDa: "Portugal",
    countryEn: "Portugal",
    tags: ["city", "family"],
    lat: 38.72,
    lon: -9.14,
  },
  {
    id: "majorca",
    nameDa: "Mallorca",
    nameEn: "Mallorca",
    countryDa: "Spanien",
    countryEn: "Spain",
    tags: ["beach", "all_inclusive", "romance"],
    lat: 39.57,
    lon: 2.65,
  },
  {
    id: "phuket",
    nameDa: "Phuket",
    nameEn: "Phuket",
    countryDa: "Thailand",
    countryEn: "Thailand",
    tags: ["beach", "romance"],
    lat: 7.88,
    lon: 98.39,
  },
  {
    id: "bangkok",
    nameDa: "Bangkok",
    nameEn: "Bangkok",
    countryDa: "Thailand",
    countryEn: "Thailand",
    tags: ["city"],
    lat: 13.76,
    lon: 100.50,
  },
  {
    id: "krabi",
    nameDa: "Krabi",
    nameEn: "Krabi",
    countryDa: "Thailand",
    countryEn: "Thailand",
    tags: ["beach", "romance"],
    lat: 8.00,
    lon: 98.91,
  },
  {
    id: "koh_samui",
    nameDa: "Koh Samui",
    nameEn: "Koh Samui",
    countryDa: "Thailand",
    countryEn: "Thailand",
    tags: ["beach", "romance", "all_inclusive"],
    lat: 9.51,
    lon: 100.01,
  },
  {
    id: "chiang_mai",
    nameDa: "Chiang Mai",
    nameEn: "Chiang Mai",
    countryDa: "Thailand",
    countryEn: "Thailand",
    tags: ["city", "family"],
    lat: 18.79,
    lon: 98.98,
  },
  {
    id: "hua_hin",
    nameDa: "Hua Hin",
    nameEn: "Hua Hin",
    countryDa: "Thailand",
    countryEn: "Thailand",
    tags: ["beach", "family"],
    lat: 12.53,
    lon: 99.96,
  },
  {
    id: "pattaya",
    nameDa: "Pattaya",
    nameEn: "Pattaya",
    countryDa: "Thailand",
    countryEn: "Thailand",
    tags: ["beach", "family", "all_inclusive"],
    lat: 12.93,
    lon: 100.88,
  },
];

export type DestinationCodeMap = Record<
  string,
  { flight?: string; hotel?: string }
>;

export const EXTERNAL_DESTINATION_CODES: DestinationCodeMap = {
  gran_canaria: { flight: "LPA", hotel: "1269" },
  tenerife: { flight: "TCI", hotel: "41007" },
  lisbon: { flight: "LIS", hotel: "1231" },
  majorca: { flight: "PMI", hotel: "1267" },
  phuket: { flight: "HKT" },
  bangkok: { flight: "BKK" },
  krabi: { flight: "KBV" },
  koh_samui: { flight: "USM" },
  chiang_mai: { flight: "CNX" },
  hua_hin: { flight: "HHH" },
  pattaya: { flight: "UTP" },
};

export function listDestinations(): Destination[] {
  return D;
}

// ---------------------------------------------------------------------------
// Base data (date-independent)
// ---------------------------------------------------------------------------

export type FlightBase = {
  destinationId: string;
  airline: string;
  direct: boolean;
  stops?: number | null;
  priceBasisDKKPerAdult: number;
  bookingUrl: string;
  bagageDKK?: number | null;
  transferDKK?: number | null;
  taxesDKK?: number | null;
  mealsDKK?: number | null;
};

export type HotelBase = {
  destinationId: string;
  name: string;
  areaLabel: string;
  pool: boolean;
  beachDistanceKm?: number | null;
  rating: number;
  reviewCount: number;
  priceBasisDKKPerRoom: number;
  bookingUrl: string;
  cityTaxDKKPerPerson?: number | null;
};

export const FLIGHT_BASES: FlightBase[] = [
  {
    destinationId: "gran_canaria",
    airline: "SønderAir",
    direct: true,
    priceBasisDKKPerAdult: 2450,
    bookingUrl: "https://example.com/fly/gran-canaria",
    bagageDKK: 350,
    transferDKK: 240,
    taxesDKK: 420,
    mealsDKK: null,
  },
  {
    destinationId: "gran_canaria",
    airline: "Nordic Wings",
    direct: false,
    priceBasisDKKPerAdult: 2100,
    bookingUrl: "https://example.com/fly/gran-canaria-via",
    bagageDKK: 300,
    transferDKK: 200,
    taxesDKK: 380,
    mealsDKK: null,
  },
  {
    destinationId: "gran_canaria",
    airline: "SeaSky Premium",
    direct: true,
    priceBasisDKKPerAdult: 2800,
    bookingUrl: "https://example.com/fly/gran-canaria-premium",
    bagageDKK: 400,
    transferDKK: 280,
    taxesDKK: 480,
    mealsDKK: 150,
  },
  {
    destinationId: "tenerife",
    airline: "Nordic Wings",
    direct: false,
    priceBasisDKKPerAdult: 2290,
    bookingUrl: "https://example.com/fly/tenerife",
    bagageDKK: 300,
    transferDKK: 260,
    taxesDKK: 410,
    mealsDKK: null,
  },
  {
    destinationId: "lisbon",
    airline: "Skandi Travel",
    direct: true,
    priceBasisDKKPerAdult: 2790,
    bookingUrl: "https://example.com/fly/lisbon",
    bagageDKK: 360,
    transferDKK: null,
    taxesDKK: 480,
    mealsDKK: null,
  },
  {
    destinationId: "majorca",
    airline: "SeaSky",
    direct: true,
    priceBasisDKKPerAdult: 2590,
    bookingUrl: "https://example.com/fly/majorca",
    bagageDKK: 340,
    transferDKK: 220,
    taxesDKK: 450,
    mealsDKK: null,
  },
  // Thailand — long-haul from CPH. Direct to HKT/BKK, connecting elsewhere.
  {
    destinationId: "phuket",
    airline: "Thai Nordic",
    direct: true,
    priceBasisDKKPerAdult: 5450,
    bookingUrl: "https://example.com/fly/phuket",
    bagageDKK: 450,
    transferDKK: 320,
    taxesDKK: 780,
    mealsDKK: 450,
  },
  {
    destinationId: "phuket",
    airline: "Nordic Wings",
    direct: false,
    priceBasisDKKPerAdult: 4790,
    bookingUrl: "https://example.com/fly/phuket-via",
    bagageDKK: 400,
    transferDKK: 290,
    taxesDKK: 720,
    mealsDKK: 380,
  },
  {
    destinationId: "bangkok",
    airline: "Thai Nordic",
    direct: true,
    priceBasisDKKPerAdult: 4890,
    bookingUrl: "https://example.com/fly/bangkok",
    bagageDKK: 430,
    transferDKK: 260,
    taxesDKK: 690,
    mealsDKK: 420,
  },
  {
    destinationId: "bangkok",
    airline: "Skandi Travel",
    direct: false,
    priceBasisDKKPerAdult: 4250,
    bookingUrl: "https://example.com/fly/bangkok-via",
    bagageDKK: 390,
    transferDKK: 240,
    taxesDKK: 640,
    mealsDKK: 350,
  },
  {
    destinationId: "krabi",
    airline: "Thai Nordic",
    direct: false,
    priceBasisDKKPerAdult: 5190,
    bookingUrl: "https://example.com/fly/krabi",
    bagageDKK: 440,
    transferDKK: 310,
    taxesDKK: 740,
    mealsDKK: 430,
  },
  {
    destinationId: "koh_samui",
    airline: "SeaSky Premium",
    direct: false,
    priceBasisDKKPerAdult: 5690,
    bookingUrl: "https://example.com/fly/koh-samui",
    bagageDKK: 460,
    transferDKK: 340,
    taxesDKK: 810,
    mealsDKK: 470,
  },
  {
    destinationId: "chiang_mai",
    airline: "Nordic Wings",
    direct: false,
    priceBasisDKKPerAdult: 5090,
    bookingUrl: "https://example.com/fly/chiang-mai",
    bagageDKK: 430,
    transferDKK: 300,
    taxesDKK: 730,
    mealsDKK: 420,
  },
  {
    destinationId: "hua_hin",
    airline: "Thai Nordic",
    direct: false,
    priceBasisDKKPerAdult: 5150,
    bookingUrl: "https://example.com/fly/hua-hin",
    bagageDKK: 440,
    transferDKK: 305,
    taxesDKK: 735,
    mealsDKK: 425,
  },
  {
    destinationId: "pattaya",
    airline: "Skandi Travel",
    direct: false,
    priceBasisDKKPerAdult: 5120,
    bookingUrl: "https://example.com/fly/pattaya",
    bagageDKK: 435,
    transferDKK: 300,
    taxesDKK: 732,
    mealsDKK: 422,
  },
];

export const HOTEL_BASES: HotelBase[] = [
  {
    destinationId: "gran_canaria",
    name: "Sunset Bay Hotel",
    areaLabel: "Strandpromenaden",
    pool: true,
    beachDistanceKm: 0.6,
    rating: 8.3,
    reviewCount: 312,
    priceBasisDKKPerRoom: 2980,
    bookingUrl: "https://example.com/hotel/sunset-bay",
    cityTaxDKKPerPerson: 0,
  },
  {
    destinationId: "gran_canaria",
    name: "CityView Residence",
    areaLabel: "Bykvarter",
    pool: false,
    beachDistanceKm: 2.6,
    rating: 7.6,
    reviewCount: 184,
    priceBasisDKKPerRoom: 2710,
    bookingUrl: "https://example.com/hotel/cityview",
    cityTaxDKKPerPerson: 65,
  },
  {
    destinationId: "gran_canaria",
    name: "Ocean Palace",
    areaLabel: "Strandkvarteret",
    pool: true,
    beachDistanceKm: 0.4,
    rating: 8.9,
    reviewCount: 520,
    priceBasisDKKPerRoom: 3400,
    bookingUrl: "https://example.com/hotel/ocean-palace",
    cityTaxDKKPerPerson: 0,
  },
  {
    destinationId: "gran_canaria",
    name: "Comfort Stay",
    areaLabel: "Middagsone",
    pool: false,
    beachDistanceKm: 1.8,
    rating: 6.8,
    reviewCount: 95,
    priceBasisDKKPerRoom: 1850,
    bookingUrl: "https://example.com/hotel/comfort-stay",
    cityTaxDKKPerPerson: 45,
  },
  {
    destinationId: "tenerife",
    name: "Terra Sol Adults+",
    areaLabel: "Ro & udsigt",
    pool: true,
    beachDistanceKm: 1.4,
    rating: 8.6,
    reviewCount: 421,
    priceBasisDKKPerRoom: 3160,
    bookingUrl: "https://example.com/hotel/terra-sol",
    cityTaxDKKPerPerson: 72,
  },
  {
    destinationId: "tenerife",
    name: "LowCost Comfort",
    areaLabel: "Nord",
    pool: false,
    beachDistanceKm: 3.1,
    rating: 7.0,
    reviewCount: 88,
    priceBasisDKKPerRoom: 2450,
    bookingUrl: "https://example.com/hotel/lowcost",
    cityTaxDKKPerPerson: 55,
  },
  {
    destinationId: "lisbon",
    name: "Alfama Boutique",
    areaLabel: "Alfama",
    pool: false,
    beachDistanceKm: 0.9,
    rating: 8.1,
    reviewCount: 251,
    priceBasisDKKPerRoom: 3520,
    bookingUrl: "https://example.com/hotel/alfama",
    cityTaxDKKPerPerson: 95,
  },
  {
    destinationId: "majorca",
    name: "Coral Gardens",
    areaLabel: "Calma Beach",
    pool: true,
    beachDistanceKm: 0.3,
    rating: 8.8,
    reviewCount: 598,
    priceBasisDKKPerRoom: 3320,
    bookingUrl: "https://example.com/hotel/coral-gardens",
    cityTaxDKKPerPerson: 0,
  },
  // Thailand — warm-year-round, low season rates differ sharply from Europe.
  {
    destinationId: "phuket",
    name: "Andaman Sands Resort",
    areaLabel: "Patong Beach",
    pool: true,
    beachDistanceKm: 0.1,
    rating: 8.6,
    reviewCount: 1840,
    priceBasisDKKPerRoom: 4250,
    bookingUrl: "https://example.com/hotel/andaman-sands",
    cityTaxDKKPerPerson: 40,
  },
  {
    destinationId: "phuket",
    name: "Old Town Guesthouse",
    areaLabel: "Phuket Old Town",
    pool: false,
    beachDistanceKm: 3.2,
    rating: 7.9,
    reviewCount: 620,
    priceBasisDKKPerRoom: 2150,
    bookingUrl: "https://example.com/hotel/old-town",
    cityTaxDKKPerPerson: 40,
  },
  {
    destinationId: "bangkok",
    name: "Riverside Loft",
    areaLabel: "Charoen Krung",
    pool: true,
    beachDistanceKm: null,
    rating: 8.4,
    reviewCount: 2310,
    priceBasisDKKPerRoom: 3150,
    bookingUrl: "https://example.com/hotel/riverside-loft",
    cityTaxDKKPerPerson: 55,
  },
  {
    destinationId: "bangkok",
    name: "Sukhumvit Suites",
    areaLabel: "Sukhumvit",
    pool: false,
    beachDistanceKm: null,
    rating: 8.0,
    reviewCount: 1490,
    priceBasisDKKPerRoom: 2480,
    bookingUrl: "https://example.com/hotel/sukhumvit",
    cityTaxDKKPerPerson: 55,
  },
  {
    destinationId: "krabi",
    name: "Railay Bay Villas",
    areaLabel: "Railay Beach",
    pool: true,
    beachDistanceKm: 0.2,
    rating: 8.9,
    reviewCount: 970,
    priceBasisDKKPerRoom: 4680,
    bookingUrl: "https://example.com/hotel/railay-bay",
    cityTaxDKKPerPerson: 40,
  },
  {
    destinationId: "krabi",
    name: "Ao Nang Budget Stay",
    areaLabel: "Ao Nang",
    pool: false,
    beachDistanceKm: 0.8,
    rating: 7.4,
    reviewCount: 430,
    priceBasisDKKPerRoom: 1780,
    bookingUrl: "https://example.com/hotel/ao-nang",
    cityTaxDKKPerPerson: 40,
  },
  {
    destinationId: "koh_samui",
    name: "Chaweng Beach Resort",
    areaLabel: "Chaweng",
    pool: true,
    beachDistanceKm: 0.1,
    rating: 8.7,
    reviewCount: 1560,
    priceBasisDKKPerRoom: 5120,
    bookingUrl: "https://example.com/hotel/chaweng",
    cityTaxDKKPerPerson: 45,
  },
  {
    destinationId: "koh_samui",
    name: "Lamai Garden Bungalow",
    areaLabel: "Lamai",
    pool: true,
    beachDistanceKm: 0.4,
    rating: 8.2,
    reviewCount: 780,
    priceBasisDKKPerRoom: 3390,
    bookingUrl: "https://example.com/hotel/lamai-garden",
    cityTaxDKKPerPerson: 45,
  },
  {
    destinationId: "chiang_mai",
    name: "Nimman House",
    areaLabel: "Nimmanhaemin",
    pool: false,
    beachDistanceKm: null,
    rating: 8.3,
    reviewCount: 1120,
    priceBasisDKKPerRoom: 1650,
    bookingUrl: "https://example.com/hotel/nimman",
    cityTaxDKKPerPerson: 30,
  },
  {
    destinationId: "chiang_mai",
    name: "Old City Hostel Plus",
    areaLabel: "Old City",
    pool: false,
    beachDistanceKm: null,
    rating: 7.7,
    reviewCount: 540,
    priceBasisDKKPerRoom: 980,
    bookingUrl: "https://example.com/hotel/old-city",
    cityTaxDKKPerPerson: 30,
  },
  {
    destinationId: "hua_hin",
    name: "Seaside Pavilion Hua Hin",
    areaLabel: "Hua Hin Beach",
    pool: true,
    beachDistanceKm: 0.1,
    rating: 8.5,
    reviewCount: 890,
    priceBasisDKKPerRoom: 3780,
    bookingUrl: "https://example.com/hotel/seaside-pavilion",
    cityTaxDKKPerPerson: 40,
  },
  {
    destinationId: "hua_hin",
    name: "Khao Takiab Resort",
    areaLabel: "Khao Takiab",
    pool: true,
    beachDistanceKm: 0.6,
    rating: 7.8,
    reviewCount: 350,
    priceBasisDKKPerRoom: 2420,
    bookingUrl: "https://example.com/hotel/khao-takiab",
    cityTaxDKKPerPerson: 40,
  },
  {
    destinationId: "pattaya",
    name: "Jomtien Beach Tower",
    areaLabel: "Jomtien",
    pool: true,
    beachDistanceKm: 0.2,
    rating: 8.1,
    reviewCount: 1340,
    priceBasisDKKPerRoom: 2980,
    bookingUrl: "https://example.com/hotel/jomtien-tower",
    cityTaxDKKPerPerson: 50,
  },
  {
    destinationId: "pattaya",
    name: "Central Pattaya Inn",
    areaLabel: "Central Pattaya",
    pool: false,
    beachDistanceKm: 1.1,
    rating: 7.3,
    reviewCount: 610,
    priceBasisDKKPerRoom: 1490,
    bookingUrl: "https://example.com/hotel/central-inn",
    cityTaxDKKPerPerson: 50,
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Add/subtract calendar days to/from a YYYY-MM-DD string (UTC). */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

/**
 * Generate flight + hotel offers for a specific date pair.
 * `destinationIds` empty → all destinations.
 */
export function offersForDates(
  departDate: string,
  returnDate: string,
  fromAirportCode: string,
  destinationIds: string[] = []
): { flights: FlightOffer[]; hotels: HotelOffer[] } {
  const destFilter = (id: string) =>
    destinationIds.length === 0 || destinationIds.includes(id);

  const flights: FlightOffer[] = FLIGHT_BASES.filter((b) =>
    destFilter(b.destinationId)
  ).map((b, i) => ({
    id: `f_${b.destinationId}_${i}_${departDate}`,
    destinationId: b.destinationId,
    airline: b.airline,
    direct: b.direct,
    stops: b.stops ?? (b.direct ? 0 : 1),
    departAirportCode: fromAirportCode,
    arriveDate: departDate,
    departDate: departDate,
    returnDepartDate: returnDate,
    returnArriveDate: returnDate,
    priceBasisDKKPerAdult: b.priceBasisDKKPerAdult,
    bookingUrl: b.bookingUrl,
    bagageDKK: b.bagageDKK ?? null,
    transferDKK: b.transferDKK ?? null,
    taxesDKK: b.taxesDKK ?? null,
    mealsDKK: b.mealsDKK ?? null,
  }));

  const hotels: HotelOffer[] = HOTEL_BASES.filter((b) =>
    destFilter(b.destinationId)
  ).map((b) => ({
    id: `h_${b.destinationId}_${b.name.toLowerCase().replace(/\s+/g, "-")}_${departDate}`,
    destinationId: b.destinationId,
    name: b.name,
    areaLabel: b.areaLabel,
    pool: b.pool,
    beachDistanceKm: b.beachDistanceKm ?? null,
    rating: b.rating,
    reviewCount: b.reviewCount,
    checkInDate: departDate,
    checkOutDate: returnDate,
    priceBasisDKKPerRoom: b.priceBasisDKKPerRoom,
    bookingUrl: b.bookingUrl,
    cityTaxDKKPerPerson: b.cityTaxDKKPerPerson ?? null,
  }));

  return { flights, hotels };
}

// ---------------------------------------------------------------------------
// Legacy wrappers (for existing tests)
// ---------------------------------------------------------------------------

export function mockFlightOffers(input: TravelSearchInput): FlightOffer[] {
  return offersForDates(
    input.departureDate,
    input.returnDate,
    input.fromAirportCode
  ).flights;
}

export function mockHotelOffers(input: TravelSearchInput): HotelOffer[] {
  return offersForDates(
    input.departureDate,
    input.returnDate,
    input.fromAirportCode
  ).hotels;
}
