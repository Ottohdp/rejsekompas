import { TripProposal } from "@/lib/types";

export function pickTopKinds(proposals: TripProposal[]) {
  if (!proposals || proposals.length === 0) {
    return { topMatch: null as TripProposal | null, bestHotel: null as TripProposal | null, cheapest: null as TripProposal | null };
  }

  const topMatch = proposals.slice().sort((a, b) => b.score - a.score)[0];
  const bestHotel = proposals.slice().sort((a, b) => b.hotel.rating - a.hotel.rating)[0];
  const cheapest = proposals.slice().sort((a, b) => a.totalBasisDKK - b.totalBasisDKK)[0];

  return { topMatch, bestHotel, cheapest };
}
