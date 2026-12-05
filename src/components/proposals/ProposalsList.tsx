"use client";

import { ProposalCard } from "@/components/proposal/ProposalCard";
import { TripProposal } from "@/lib/types";
import { pickTopKinds } from "@/lib/pickKinds";
import { formatDKK } from "@/lib/format";

export type LayoutOption = "compare" | "gallery" | "budget";

const headings: Record<LayoutOption, string> = {
  compare: "Sammenlign forslag",
  gallery: "Gå på opdagelse",
  budget: "Forslag efter pris",
};
const lowestPriceLabel = "Laveste basispris blandt viste forslag";

export default function ProposalsList({ proposals, layout, budget }: {
  proposals: TripProposal[];
  layout: LayoutOption;
  budget: number;
}) {
  const kinds = pickTopKinds(proposals);
  const ordered = layout === "budget"
    ? [...proposals].sort((a, b) => a.totalBasisDKK - b.totalBasisDKK)
    : proposals;

  return (
    <>
      <h2 className="travel-results-title" id="travel-results-title">{headings[layout]}</h2>
      {layout === "budget" && (
        <p className="travel-budget-banner">
          <span><strong>{formatDKK(budget)}</strong> · Dit budget for fly + hotel</span>
          <small>Tillæg kan komme oveni. Beløbet til overs er ikke en rabat.</small>
        </p>
      )}
      <div className="travel-cards">
        {ordered.map((proposal) => (
          <ProposalCard key={proposal.id} proposal={proposal}
            label={layout === "budget" && kinds.cheapest?.id === proposal.id ? lowestPriceLabel
              : kinds.topMatch?.id === proposal.id ? "Bedste samlede match"
              : kinds.bestHotel?.id === proposal.id ? "Bedst anmeldt hotel"
              : kinds.cheapest?.id === proposal.id ? lowestPriceLabel : undefined}
            showPostcard={layout === "gallery"} budget={layout === "budget" ? budget : undefined}
          />
        ))}
      </div>
    </>
  );
}
