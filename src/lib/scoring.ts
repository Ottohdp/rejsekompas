import { Destination, FlightOffer, HotelOffer, TravelSearchInput, TripProposal } from "@/lib/types";

export type RankedResult = {
  proposals: TripProposal[];
  meta: {
    destinationsCount: number;
    usedMock: boolean;
  };
};

const NEAR_BEACH_KM = 0.8;

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function formatDa(n: number) {
  return new Intl.NumberFormat("da-DK").format(n);
}

function buildReasons(input: TravelSearchInput, dest: Destination, p: TripProposal) {
  const reasons: string[] = [];

  // Hard constraints (already filtered elsewhere)
  if (input.wishes.pool && p.hotel.pool) {
    reasons.push("Pool: hotellet har pool.");
  } else if (input.wishes.pool && !p.hotel.pool) {
    reasons.push("Pool: hotellet har ikke pool (ønske ikke opfyldt).");
  }

  if (input.wishes.directFlight) {
    if (p.flight.direct) reasons.push("Direkte fly: ja.");
    else reasons.push("Direkte fly: nej.");
  }

  if (input.wishes.nearBeach) {
    if (p.hotel.beachDistanceKm != null) {
      const dist = p.hotel.beachDistanceKm.toFixed(1);
      reasons.push(`Nær stranden: ca. ${dist} km.`);
    } else {
      reasons.push("Nær stranden: afstanden kunne ikke hentes.");
    }
  }

  // Ranking highlights
  reasons.push(`Hotel: ${p.hotel.rating.toFixed(1)}/10 (ca. ${formatDa(p.hotel.reviewCount)} anmeldelser).`);

  if (p.totalBasisDKK <= input.budgetBasisFlightHotelDKK * 0.95) {
    reasons.push("Pris: under dit budget (basis fly+hotel).");
  } else {
    reasons.push("Pris: matcher dit basisbudget (fly+hotel).");
  }

  // Travel type matching
  const matches = input.travelTypes.filter(t => {
    if (t === "Strand/sol" && dest.tags.includes("beach")) return true;
    if (t === "City break" && dest.tags.includes("city")) return true;
    if (t === "Familie" && dest.tags.includes("family")) return true;
    if (t === "Romantik" && dest.tags.includes("romance")) return true;
    if (t === "All-inclusive" && dest.tags.includes("all_inclusive")) return true;
    return false;
  });

  if (matches.length > 0) {
    reasons.push(`Rejsetype: matcher dine præferencer (${matches.join(", ")}).`);
  }

  return reasons;
}

export function scoreAndRankTrip(
  input: TravelSearchInput,
  destinations: Destination[],
  flights: FlightOffer[],
  hotels: HotelOffer[],
  opts?: { usedMock?: boolean }
): RankedResult {
  const destById = new Map(destinations.map((d) => [d.id, d]));
  const usedMock = opts?.usedMock ?? false;
  const proposalsRaw: TripProposal[] = [];

  for (const f of flights) {
    if (!Number.isFinite(f.priceBasisDKKPerAdult) || f.priceBasisDKKPerAdult <= 0) continue;
    for (const h of hotels.filter((x) => x.destinationId === f.destinationId)) {
      if (!Number.isFinite(h.priceBasisDKKPerRoom) || h.priceBasisDKKPerRoom <= 0) continue;
      if (h.checkInDate !== f.arriveDate || h.checkOutDate !== f.returnDepartDate) {
        continue;
      }
      const nights = diffNights(h.checkInDate, h.checkOutDate);
      if (!Number.isFinite(nights) || nights < 1) continue;

      if (input.requireWishes && (
        (input.wishes.pool && h.pool !== true) ||
        (input.wishes.directFlight && f.direct !== true) ||
        (input.wishes.nearBeach && !(h.beachDistanceKm != null && h.beachDistanceKm >= 0 && h.beachDistanceKm <= NEAR_BEACH_KM))
      )) continue;

      const flightBasisDKKTotal = f.priceBasisDKKPerAdult * input.travelersAdults;
      const hotelBasisDKKTotal = h.priceBasisDKKPerRoom * input.rooms;
      const totalBasisDKK = flightBasisDKKTotal + hotelBasisDKKTotal;

      if (totalBasisDKK > input.budgetBasisFlightHotelDKK + 0.0001) continue;

      const dest = destById.get(h.destinationId);
      if (!dest) continue;

      // --- Scoring components ---
      const hotelRatingScore = clamp01(Number.isFinite(h.rating) ? h.rating / 10 : 0);
      const reviewsScore = clamp01(Math.log10(Math.max(10, Number.isFinite(h.reviewCount) ? h.reviewCount : 0)) / 4);

      // Dynamic weights based on user wishes
      // Rating (0.35), reviews (0.15), travel type (0.1), and wishes (0.4) sum to 1.
      const hasPoolWish = !!input.wishes.pool;
      const hasBeachWish = !!input.wishes.nearBeach;
      const hasDirectWish = !!input.wishes.directFlight;

      // Calculate dynamic weights for wishes
      // Distribute the wish weight across the wishes the user actually selected.
      // If they only care about one, it gets more weight.
      const activeWishes = [hasPoolWish, hasBeachWish, hasDirectWish].filter(Boolean).length;
      
      const wishWeight = 0.4;
      const poolWeight = activeWishes > 0 ? (hasPoolWish ? wishWeight / activeWishes : 0) : wishWeight / 3;
      const beachWeight = activeWishes > 0 ? (hasBeachWish ? wishWeight / activeWishes : 0) : wishWeight / 3;
      const directWeight = activeWishes > 0 ? (hasDirectWish ? wishWeight / activeWishes : 0) : wishWeight / 3;

      const poolScore = input.wishes.pool
        ? h.pool ? 1 : 0
        : h.pool ? 0.4 : 0;

      const nearBeachScore = (() => {
        if (!input.wishes.nearBeach) return h.beachDistanceKm != null ? 0.3 : 0;
        if (h.beachDistanceKm == null) return 0;
        if (h.beachDistanceKm <= NEAR_BEACH_KM) return 1;
        if (h.beachDistanceKm <= 2.0) return 0.6;
        if (h.beachDistanceKm <= 3.5) return 0.25;
        return 0;
      })();

      const directFlightScore = input.wishes.directFlight
        ? f.direct ? 1 : 0
        : f.direct ? 0.4 : 0;

      const travelTypeScore = (() => {
        let score = 0;
        for (const t of input.travelTypes) {
          if (t === "Strand/sol" && dest?.tags.includes("beach")) score += 1;
          if (t === "City break" && dest?.tags.includes("city")) score += 1;
          if (t === "Familie" && dest?.tags.includes("family")) score += 1;
          if (t === "Romantik" && dest?.tags.includes("romance")) score += 1;
          if (t === "All-inclusive" && dest?.tags.includes("all_inclusive")) score += 1;
        }
        return Math.min(1, score / Math.max(1, input.travelTypes.length));
      })();

      const score =
        hotelRatingScore * 0.35 +
        reviewsScore * 0.15 +
        poolScore * poolWeight +
        nearBeachScore * beachWeight +
        directFlightScore * directWeight +
        travelTypeScore * 0.1;

      const proposal: TripProposal = {
        id: `p_${f.id}_${h.id}`,
        destinationId: h.destinationId,
        destinationLabel: dest?.nameDa ?? h.areaLabel,
        flight: f,
        hotel: h,
        nights,
        flightBasisDKKTotal,
        hotelBasisDKKTotal,
        totalBasisDKK,
        bagageDKKTotal: f.bagageDKK ?? null,
        transferDKKTotal: f.transferDKK ?? null,
        mealsDKKTotal: f.mealsDKK ?? null,
        localTaxesDKKTotal:
          h.cityTaxDKKPerPerson != null
            ? h.cityTaxDKKPerPerson * input.travelersAdults
            : null,
        score,
        matchReasons: [],
        scoreBreakdown: {
          hotelRatingScore,
          reviewsScore,
          poolScore,
          nearBeachScore,
          directFlightScore,
          travelTypeScore,
          totalBasisDKK,
        },
        explanation: "",
      };

      proposal.matchReasons = buildReasons(input, dest!, proposal);

      const explanationParts: string[] = [];
      const ratingLabel = h.rating >= 8.0 ? "stærke" : h.rating >= 6.5 ? "gode" : "svage";
      explanationParts.push(`Hotel vurdering (${h.rating.toFixed(1)}/10) og anmeldelser er ${ratingLabel}.`);
      
      if (input.wishes.pool) explanationParts.push(h.pool ? "Pool matcher dit ønske." : "Hotellet har ikke pool.");
      if (input.wishes.nearBeach) {
        explanationParts.push(h.beachDistanceKm != null ? `Afstand til stranden: ${h.beachDistanceKm.toFixed(1)} km.` : "Afstand til stranden: ukendt.");
      }
      if (input.wishes.directFlight) explanationParts.push(f.direct ? "Direkte fly." : "Ikke direkte fly.");
      
      // Summarize the score logic briefly
      if (score > 0.8) explanationParts.push("Dette er et fremragende match på dine præferencer.");
      else if (score > 0.6) explanationParts.push("Et godt match til dine ønsker.");
      else explanationParts.push("Et basismatch til din søgning.");

      explanationParts.push(`Samlet basispris (fly+hotel) ligger inden for dit budget.`);

      proposal.explanation = explanationParts.join(" ");

      proposalsRaw.push(proposal);
    }
  }

  const proposalsSorted = proposalsRaw
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  for (const p of proposalsSorted) {
    if (p.matchReasons.length === 0) {
      p.matchReasons = ["Match baseret på pris og hoteldata."];
    }
  }

  return {
    proposals: proposalsSorted,
    meta: {
      destinationsCount: destinations.length,
      usedMock,
    },
  };
}

function diffNights(arrive: string, depart: string) {
  const a = new Date(arrive + "T00:00:00Z");
  const d = new Date(depart + "T00:00:00Z");
  const ms = d.getTime() - a.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}
