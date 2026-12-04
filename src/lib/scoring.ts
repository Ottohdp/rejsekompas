import { Destination, FlightOffer, HotelOffer, TravelSearchInput, TripProposal } from "@/lib/types";

export type RankedResult = {
  proposals: TripProposal[];
  meta: {
    destinationsCount: number;
    usedMock: boolean;
  };
};

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function formatDa(n: number) {
  return new Intl.NumberFormat("da-DK").format(n);
}

function buildReasons(input: TravelSearchInput, dest: Destination, p: TripProposal) {
  const reasons: string[] = [];

  // Hard/first constraints (we already filter for strict match elsewhere)
  if (input.wishes.pool && p.hotel.pool) {
    reasons.push("Pool: hotellet har pool.");
  } else if (input.wishes.pool && !p.hotel.pool) {
    reasons.push("Pool: ikke bekræftet (hotellet har ikke pool i data). ");
  }

  if (input.wishes.directFlight) {
    if (p.flight.direct) reasons.push("Direkte fly: ja.");
    else reasons.push("Direkte fly: nej.");
  }

  if (input.wishes.nearBeach) {
    if (p.hotel.beachDistanceKm != null) {
      if (p.hotel.beachDistanceKm <= 0.8) {
        reasons.push("Nær stranden: ca. " + p.hotel.beachDistanceKm.toFixed(1) + " km.");
      } else {
        reasons.push("Nær stranden: ca. " + p.hotel.beachDistanceKm.toFixed(1) + " km.");
      }
    } else {
      reasons.push("Nær stranden: afstanden kunne ikke hentes (ukendt).");
    }
  }

  // Ranking reasons
  reasons.push(
    `Hotel: ${p.hotel.rating.toFixed(1)}/10 (ca. ${formatDa(p.hotel.reviewCount)} anmeldelser).`
  );

  if (p.totalBasisDKK <= input.budgetBasisFlightHotelDKK * 0.95) {
    reasons.push("Pris: under dit budget (basis fly+hotel). ");
  } else {
    reasons.push("Pris: matcher dit basisbudget (fly+hotel). ");
  }

  if (dest.tags.includes("beach") && input.travelTypes.includes("Strand/sol")) {
    reasons.push("Rejsetype: strand/sol matcher destinationens profil.");
  }
  if (dest.tags.includes("city") && input.travelTypes.includes("City break")) {
    reasons.push("Rejsetype: city break matcher destinationens profil.");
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
  // fallback: if used with real adapters, caller should provide already fetched arrays.
  // This scoring function is kept pure; it expects flights/hotels already assembled
  // into proposals (we build proposals here for the MVP).
  const destById = new Map(destinations.map((d) => [d.id, d]));

  const usedMock = opts?.usedMock ?? false;

  // hard constraints: exact date match (depart/return as in hotel)
  const proposalsRaw: TripProposal[] = [];

  for (const f of flights) {
    for (const h of hotels.filter((x) => x.destinationId === f.destinationId)) {
      const nights = diffNights(f.arriveDate, f.returnArriveDate);
      // Strict match: hotel check-in/out must match flight arrival/depart calendar dates.
      // For the MVP data, we align by dates only.
      if (
        h.checkInDate !== f.arriveDate ||
        h.checkOutDate !== f.returnArriveDate
      ) {
        continue;
      }

      const totalBasisDKK = f.priceBasisDKKPerAdult * input.travelersAdults +
        h.priceBasisDKKPerRoom * input.rooms;

      if (totalBasisDKK > input.budgetBasisFlightHotelDKK + 0.0001) continue;

      const dest = destById.get(h.destinationId);
      if (!dest) continue;

      const hotelRatingScore = h.rating / 10;
      const reviewsScore = clamp01(Math.log10(Math.max(10, h.reviewCount)) / 4); // 0..1-ish

      const poolScore = input.wishes.pool
        ? h.pool
          ? 1
          : 0
        : h.pool
          ? 0.4
          : 0;

      const nearBeachScore = (() => {
        if (!input.wishes.nearBeach) return h.beachDistanceKm != null ? 0.3 : 0;
        if (h.beachDistanceKm == null) return 0;
        // <=0.8km good, <=2 ok
        if (h.beachDistanceKm <= 0.8) return 1;
        if (h.beachDistanceKm <= 2.0) return 0.6;
        if (h.beachDistanceKm <= 3.5) return 0.25;
        return 0;
      })();

      const directFlightScore = input.wishes.directFlight
        ? f.direct
          ? 1
          : 0
        : f.direct
          ? 0.4
          : 0;

      const travelTypeScore = (() => {
        // crude: use destination tags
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
        poolScore * 0.15 +
        nearBeachScore * 0.15 +
        directFlightScore * 0.1 +
        travelTypeScore * 0.1;

      const proposal: TripProposal = {
        id: `p_${f.id}_${h.id}`,
        destinationId: h.destinationId,
        destinationLabel: dest?.nameDa ?? h.areaLabel,
        flight: f,
        hotel: h,
        nights,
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
        },
        explanation: "",
      };

      proposal.matchReasons = buildReasons(input, dest!, proposal);

      // compact one paragraph explanation
      const explanationParts: string[] = [];
      const ratingLabel = h.rating >= 8.0 ? "stærke" : h.rating >= 6.5 ? "gode" : "svage";
      explanationParts.push(`Hotel vurdering (${h.rating.toFixed(1)}/10) og anmeldelser er ${ratingLabel}.`);
      if (input.wishes.pool) explanationParts.push(h.pool ? `Pool matcher.` : `Pool matcher ikke.`);
      if (input.wishes.nearBeach)
        explanationParts.push(
          h.beachDistanceKm != null
            ? `Afstand til stranden: ${h.beachDistanceKm.toFixed(1)} km.`
            : `Afstand til stranden: ukendt.`
        );
      if (input.wishes.directFlight)
        explanationParts.push(f.direct ? `Direkte fly.` : `Ikke direkte fly.`);
      explanationParts.push(`Samlet basispris (fly+hotel) ligger inden for dit budget.`);

      proposal.explanation = explanationParts.join(" ");

      proposalsRaw.push(proposal);
    }
  }

  const proposalsSorted = proposalsRaw
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  for (const p of proposalsSorted) {
    // ensure reasons is not empty
    if (p.matchReasons.length === 0) {
      p.matchReasons = ["Match baseret på pris og hoteldata.".trim()];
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
