import { listDestinations, addDays, EXTERNAL_DESTINATION_CODES } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";
import { FlightOffer, HotelOffer, TravelSearchInput } from "@/lib/types";
import { flightManager } from "@/lib/adapters/flight/manager";
import { hotelManager } from "@/lib/adapters/hotel/manager";
import { env } from "@/lib/config";

export async function searchTrips(input: TravelSearchInput) {
  const allDestinations = listDestinations();

  const query = (input.destinationQuery ?? "").trim().toLowerCase();
  const providedDestId = input.destinationId ?? null;

  // Resolve destinationId from query if not explicitly provided
  let destinationId = providedDestId;
  if (!destinationId && query) {
    const matched = allDestinations.find((d) =>
      [d.nameDa, d.nameEn, d.countryDa, d.countryEn].some((x) =>
        x.toLowerCase().includes(query)
      )
    );
    if (matched) destinationId = matched.id;
  }

  const destinationCandidates = allDestinations.filter((d) => {
    const matchId = destinationId ? d.id === destinationId : true;
    const matchQuery = query
      ? [d.nameDa, d.nameEn, d.countryDa, d.countryEn].some((x) =>
          x.toLowerCase().includes(query)
        )
      : true;
    return matchId && matchQuery;
  });

  const flexDays = input.flexDays ?? 0;

  // Resolve external codes for this destination (used by external adapters)
  const extCodes = destinationId ? EXTERNAL_DESTINATION_CODES[destinationId] : undefined;
  const flightDestCode = extCodes?.flight ?? undefined;
  const hotelDestCode = extCodes?.hotel ?? undefined;

  // Human destination name for adapters that resolve by name rather than by
  // destination code (Makcorps /mapping needs a name to find its city id).
  const matchedDest = destinationId
    ? allDestinations.find((d) => d.id === destinationId)
    : undefined;
  const destinationName = matchedDest?.nameEn ?? (input.destinationQuery?.trim() || null);

  // Build all candidate date pairs (fixed: 1 pair; flex: ±flexDays)
  const datePairs: Array<{ depart: string; return: string }> = [];
  if (input.dateMode === "flex" && flexDays > 0) {
    for (let offset = -flexDays; offset <= flexDays; offset++) {
      datePairs.push({
        depart: addDays(input.departureDate, offset),
        return: addDays(input.returnDate, offset),
      });
    }
  } else {
    datePairs.push({
      depart: input.departureDate,
      return: input.returnDate,
    });
  }

  // Collect flights and hotels across all date pairs using adapter managers
  const allFlights: FlightOffer[] = [];
  const allHotels: HotelOffer[] = [];
  const demoFlightIds = new Set<string>();
  const demoHotelIds = new Set<string>();
  let flightSource = "mock";
  let hotelSource = "mock";
  let flightError: string | undefined;
  let hotelError: string | undefined;

  for (const pair of datePairs) {
    const flightResult = await flightManager.searchFlights({
      fromAirportCode: input.fromAirportCode,
      departDate: pair.depart,
      returnDate: pair.return,
      destinationId: flightDestCode,
    });
    allFlights.push(...flightResult.items);
    if (flightResult.usedMock) for (const offer of flightResult.items) demoFlightIds.add(offer.id);
    if (flightResult.items.length > 0 && flightSource === "mock") {
      flightSource = flightResult.adapter;
      flightError = flightResult.error;
    }

    const hotelResult = await hotelManager.searchHotels({
      destinationId: hotelDestCode,
      destinationName,
      checkInDate: pair.depart,
      checkOutDate: pair.return,
    });
    allHotels.push(...hotelResult.items);
    if (hotelResult.usedMock) for (const offer of hotelResult.items) demoHotelIds.add(offer.id);
    if (hotelResult.items.length > 0 && hotelSource === "mock") {
      hotelSource = hotelResult.adapter;
      hotelError = hotelResult.error;
    }
  }

  // Deduplicate by id (same flight/hotel can appear across date pairs in flex mode)
  const seenFlights = new Set<string>();
  const uniqueFlights = allFlights.filter((f) => {
    if (seenFlights.has(f.id)) return false;
    seenFlights.add(f.id);
    return true;
  });

  const seenHotels = new Set<string>();
  const uniqueHotels = allHotels.filter((h) => {
    if (seenHotels.has(h.id)) return false;
    seenHotels.add(h.id);
    return true;
  });

  const usedMock = flightSource === "mock" && hotelSource === "mock";

  // Adapters tag offers with the *external* destination code (IATA for flights,
  // Trip.com city id for hotels). Scoring joins flights+hotels on destinationId
  // and looks destinations up by *internal* id, so normalise back here.
  const normalizeDestinationIds = <T extends { destinationId?: string | null }>(
    offers: T[]
  ): T[] =>
    destinationId
      ? offers.map((o) => ({ ...o, destinationId }))
      : offers;

  const ranked = scoreAndRankTrip(
    input,
    destinationCandidates,
    normalizeDestinationIds(uniqueFlights),
    normalizeDestinationIds(uniqueHotels),
    { usedMock }
  );

  const status = ranked.proposals.length ? "ok" : "data_utilgængelig";

  return {
    status,
    proposals: ranked.proposals.map((proposal) => ({
      ...proposal,
      isDemo: demoFlightIds.has(proposal.flight.id) || demoHotelIds.has(proposal.hotel.id),
    })),
    meta: ranked.meta,
    usedAdapters: {
      flights: flightSource,
      hotels: hotelSource,
      scraping: env.enableScraping,
      mock: usedMock,
      flightError,
      hotelError,
      // Which adapters were attempted (in priority order)
      adaptersAttempted: [
        ...(env.aviationStackKey ? ["aviationstack"] : []),
        ...(env.flightApiKey ? ["flightapi"] : []),
        ...(env.enableScraping ? ["headless-flight-scraper"] : []),
        "mock",
      ].filter((v, i, a) => a.indexOf(v) === i),
      hotelAdaptersAttempted: [
        ...(env.stayApiKey ? ["stayapi"] : []),
        ...(env.hotelbedsKey ? ["hotelbeds"] : []),
        ...(env.makcorpsKey ? ["makcorps"] : []),
        ...(env.enableScraping ? ["headless-hotel-scraper"] : []),
        "mock",
      ].filter((v, i, a) => a.indexOf(v) === i),
    },
  };
}
