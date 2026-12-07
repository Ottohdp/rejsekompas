import { TripProposal } from "@/lib/types";

export function compareHotelRatings(a: TripProposal, b: TripProposal) {
  const aRating = a.hotel.reviewCount > 0 ? a.hotel.rating : -1;
  const bRating = b.hotel.reviewCount > 0 ? b.hotel.rating : -1;
  return bRating - aRating || b.hotel.reviewCount - a.hotel.reviewCount;
}

export function pickTopKinds(proposals: TripProposal[]) {
  if (!proposals || proposals.length === 0) {
    return { topMatch: null as TripProposal | null, bestHotel: null as TripProposal | null, cheapest: null as TripProposal | null };
  }

  const topMatch = proposals.slice().sort((a, b) => b.score - a.score)[0];
  const bestHotel = proposals.filter((p) => p.hotel.reviewCount > 0).sort(compareHotelRatings)[0] ?? null;
  const cheapest = proposals.slice().sort((a, b) => a.totalBasisDKK - b.totalBasisDKK)[0];

  return { topMatch, bestHotel, cheapest };
}
