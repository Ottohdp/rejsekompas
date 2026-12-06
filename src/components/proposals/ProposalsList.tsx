import { ProposalCard } from "@/components/proposal/ProposalCard";
import { TripProposal } from "@/lib/types";
import { pickTopKinds } from "@/lib/pickKinds";

export default function ProposalsList({ proposals, budget }: { proposals: TripProposal[]; budget: number }) {
  const kinds = pickTopKinds(proposals);

  return (
    <>
      <h2 className="travel-results-title">Gå på opdagelse</h2>
      <div className="travel-cards">
        {proposals.map((proposal) => (
          <ProposalCard key={proposal.id} proposal={proposal} budget={budget}
            label={kinds.topMatch?.id === proposal.id ? "Bedste samlede match"
              : kinds.bestHotel?.id === proposal.id ? "Bedst anmeldt hotel"
              : kinds.cheapest?.id === proposal.id ? "Laveste basispris blandt viste forslag" : undefined}
          />
        ))}
      </div>
    </>
  );
}
