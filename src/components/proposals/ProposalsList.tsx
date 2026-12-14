import { useState } from "react";
import { ProposalCard } from "@/components/proposal/ProposalCard";
import { ProposalComparison } from "@/components/proposal/ProposalComparison";
import { TripProposal } from "@/lib/types";
import { compareHotelRatings, pickTopKinds } from "@/lib/pickKinds";

export default function ProposalsList({ proposals, budget }: { proposals: TripProposal[]; budget: number }) {
  const [sort, setSort] = useState("match");
  const kinds = pickTopKinds(proposals);
  const sorted = sort === "price"
    ? [...proposals].sort((a, b) => a.totalBasisDKK - b.totalBasisDKK)
    : sort === "rating"
      ? [...proposals].sort(compareHotelRatings)
      : proposals;

  return (
    <>
      <div className="travel-results-bar">
        <h2 className="travel-results-title">Gå på opdagelse</h2>
        {proposals.length > 1 && (
          <label className="travel-results-sort">
            Sortér forslag
            <select value={sort} onChange={(event) => setSort(event.currentTarget.value)}>
              <option value="match">Bedste match</option>
              <option value="price">Laveste basispris</option>
              <option value="rating">Højeste hotelbedømmelse</option>
            </select>
          </label>
        )}
      </div>
      <div className="travel-cards">
        {sorted.map((proposal) => (
          <ProposalCard key={proposal.id} proposal={proposal} budget={budget}
            label={kinds.topMatch?.id === proposal.id ? "Bedste samlede match"
              : kinds.bestHotel?.id === proposal.id ? "Bedst anmeldt hotel"
              : kinds.cheapest?.id === proposal.id ? "Laveste basispris blandt viste forslag" : undefined}
          />
        ))}
      </div>
      {proposals.length > 1 && <ProposalComparison proposals={sorted} />}
    </>
  );
}
