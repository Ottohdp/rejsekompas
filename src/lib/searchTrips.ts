import { listDestinations, addDays, EXTERNAL_DESTINATION_CODES, offersForDates } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";
import { FlightOffer, HotelOffer, TravelSearchInput } from "@/lib/types";
import { flightManager } from "@/lib/adapters/flight/manager";
import { hotelManager } from "@/lib/adapters/hotel/manager";
import type { AdapterAttempt } from "@/lib/adapters/failover";
import { env } from "@/lib/config";
import { validQuote } from "@/lib/quote";
import { getDestinationWeather } from "@/lib/weather";
import { addSearchHistory } from "@/lib/searchHistory";

function attempted(attempts: AdapterAttempt[]) {
  return attempts.filter(a => a.outcome !== "skipped").map(a => a.adapter);
}

export async function searchTrips(input: TravelSearchInput) {
  const allDestinations = listDestinations();

  const query = (input.destinationQuery ?? "").trim().toLowerCase();
  const destinationCandidates = allDestinations.filter((destination) =>
    (!input.destinationId || destination.id === input.destinationId) &&
    (!query || [destination.nameDa, destination.nameEn, destination.countryDa, destination.countryEn]
      .some((value) => value.toLowerCase().includes(query)))
  );
  const matchedDest = destinationCandidates.length === 1 ? destinationCandidates[0] : undefined;
  const flexDays = input.flexDays ?? 0;
  // A unique country or partial match is still broad unless the user selected it.
  const tryProviders = env.enableExperimentalTravelApis && input.dateMode === "fixed" && matchedDest !== undefined && (
    input.destinationId === matchedDest.id ||
    query === matchedDest.nameDa.toLowerCase() ||
    query === matchedDest.nameEn.toLowerCase()
  );
  const extCodes = matchedDest && EXTERNAL_DESTINATION_CODES[matchedDest.id];
  const hotelDestCode = extCodes?.hotel;
  const flightDestCode = extCodes?.flight;

  function normalizeProviderIds<T extends { destinationId: string }>(offers: T[], externalId?: string): T[] {
    if (!matchedDest) return [];
    return offers.flatMap((offer) => {
      if (offer.destinationId === matchedDest.id) return [offer];
      if (externalId && offer.destinationId === externalId) return [{ ...offer, destinationId: matchedDest.id }];
      return [];
    });
  }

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
  let flightAttempts: AdapterAttempt[] = [];
  let hotelAttempts: AdapterAttempt[] = [];

  for (const pair of datePairs.length > 0 ? datePairs : []) {
    if (!tryProviders) {
      const candidateIds = destinationCandidates.length > 0
        ? destinationCandidates.map(({ id }) => id)
        : [];
      const demo = offersForDates(pair.depart, pair.return, input.fromAirportCode, candidateIds);
      allFlights.push(...demo.flights);
      allHotels.push(...demo.hotels);
      for (const offer of demo.flights) demoFlightIds.add(offer.id);
      for (const offer of demo.hotels) demoHotelIds.add(offer.id);
      continue;
    }

    const flightResult = await flightManager.searchFlights({
      fromAirportCode: input.fromAirportCode,
      departDate: pair.depart,
      returnDate: pair.return,
      destinationId: matchedDest.id,
      adults: input.travelersAdults,
    });
    if (flightResult.items.length > 0 && flightSource === "mock") {
      flightSource = flightResult.adapter;
    }
    if (flightResult.attempts?.length) flightAttempts = flightResult.attempts;

    const hotelResult = await hotelManager.searchHotels({
      destinationId: hotelDestCode,
      destinationName: matchedDest.nameEn,
      checkInDate: pair.depart,
      checkOutDate: pair.return,
      adults: input.travelersAdults,
      rooms: input.rooms,
    });
    const flights = flightResult.usedMock ? [] : normalizeProviderIds(flightResult.items, flightDestCode).filter(f =>
      f.departAirportCode === input.fromAirportCode && f.departDate === pair.depart &&
      f.returnDepartDate === pair.return && validQuote(f.quote, input.travelersAdults));
    const hotels = hotelResult.usedMock ? [] : normalizeProviderIds(hotelResult.items, hotelDestCode).filter(h =>
      h.checkOutDate === pair.return && validQuote(h.quote, input.travelersAdults, input.rooms));
    // Never combine a real observation with demo amounts or an unverified legacy adapter.
    const compatible = flights.some(f => hotels.some(h => h.destinationId === f.destinationId &&
      h.checkInDate === f.arriveDate && h.checkOutDate === f.returnDepartDate));
    if (compatible) {
      allFlights.push(...flights);
      allHotels.push(...hotels);
    } else {
      const demo = offersForDates(pair.depart, pair.return, input.fromAirportCode, [matchedDest.id]);
      allFlights.push(...demo.flights);
      allHotels.push(...demo.hotels);
      demo.flights.forEach(f => demoFlightIds.add(f.id));
      demo.hotels.forEach(h => demoHotelIds.add(h.id));
    }
    if (hotelResult.items.length > 0 && hotelSource === "mock") {
      hotelSource = hotelResult.adapter;
    }
    if (hotelResult.attempts?.length) hotelAttempts = hotelResult.attempts;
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

  const usedMock = demoFlightIds.size > 0 || demoHotelIds.size > 0;

  const ranked = scoreAndRankTrip(
    input,
    destinationCandidates,
    uniqueFlights,
    uniqueHotels,
    { usedMock }
  );

  // Hent vejr per destination (dedupliceret, parallel)
  const destIds = Array.from(new Set(ranked.proposals.map((p) => p.destinationId)));
  const weatherByDest = new Map<string, NonNullable<typeof ranked.proposals[0]["weather"]>>();
  await Promise.all(
    destIds.map(async (destId) => {
      const dest = destinationCandidates.find((d) => d.id === destId);
      if (!dest) return;
      const weather = await getDestinationWeather(dest, input.departureDate, input.returnDate);
      if (weather) weatherByDest.set(destId, weather);
    })
  );

  const status = ranked.proposals.length ? "ok" : "data_utilgængelig";

  // Gem søgninger til prishistorik (ikke-blokerende, fejl tolereres)
  for (const proposal of ranked.proposals) {
    if (!proposal.flight.quote || !proposal.hotel.quote ||
        demoFlightIds.has(proposal.flight.id) || demoHotelIds.has(proposal.hotel.id)) continue;
    try {
      addSearchHistory({
        destinationId: proposal.destinationId,
        destinationLabel: proposal.destinationLabel,
        departureDate: proposal.flight.departDate,
        returnDate: proposal.flight.returnDepartDate,
        totalBasisDKK: proposal.totalBasisDKK,
        flightBasisDKKTotal: proposal.flightBasisDKKTotal,
        hotelBasisDKKTotal: proposal.hotelBasisDKKTotal,
        fetchedAt: Math.min(proposal.flight.quote.fetchedAt, proposal.hotel.quote.fetchedAt),
      });
    } catch {
      // Prishistorik er best effort; fejl må ikke blokere søgningen
    }
  }

  return {
    status,
    proposals: ranked.proposals.map((proposal) => ({
      ...proposal,
      weather: weatherByDest.get(proposal.destinationId) ?? undefined,
      isDemo: demoFlightIds.has(proposal.flight.id) || demoHotelIds.has(proposal.hotel.id),
      priceStatus: (demoFlightIds.has(proposal.flight.id) || demoHotelIds.has(proposal.hotel.id)) ? "demo" as const : "indicative" as const,
      fetchedAt: proposal.flight.quote && proposal.hotel.quote ? Math.min(proposal.flight.quote.fetchedAt, proposal.hotel.quote.fetchedAt) : undefined,
    })),
    meta: ranked.meta,
    usedAdapters: {
      flights: flightSource,
      hotels: hotelSource,
      scraping: false,
      mock: usedMock,
      adaptersAttempted: tryProviders ? attempted(flightAttempts) : ["mock"],
      hotelAdaptersAttempted: tryProviders ? attempted(hotelAttempts) : ["mock"],
      flightFailover: flightAttempts,
      hotelFailover: hotelAttempts,
    },
  };
}
