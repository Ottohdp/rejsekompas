"use client";

import React, { useMemo } from "react";
import { ProposalCard } from "@/components/proposal/ProposalCard";
import { TripProposal } from "@/lib/types";
import { pickTopKinds } from "@/lib/pickKinds";

export default function ProposalsList({
  proposals,
}: {
  proposals: TripProposal[];
}) {
  const kinds = useMemo(() => pickTopKinds(proposals), [proposals]);

  return (
    <div className="mt-6">
      <h2 className="text-lg font-bold">Forslag</h2>

      <div className="mt-4 grid grid-cols-1 gap-4">
        {proposals.map((p) => {
          const kindLabel =
            kinds.topMatch?.id === p.id
              ? "Bedste samlede match"
              : kinds.bestHotel?.id === p.id
                ? "Bedst anmeldt hotel"
                : kinds.cheapest?.id === p.id
                  ? "Billigste match"
                  : null;

          return (
            <div key={p.id}>
              {kindLabel ? (
                <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
                  {kindLabel}
                </div>
              ) : null}
              <ProposalCard proposal={p} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
