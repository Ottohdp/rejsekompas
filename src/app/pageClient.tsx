"use client";

import { useState } from "react";
import SearchForm from "@/components/search/SearchForm";
import ProposalsList from "@/components/proposals/ProposalsList";
import { SearchFormValues } from "@/components/search/defaults";
import { TripProposal } from "@/lib/types";

export default function HomePage() {
  const [proposals, setProposals] = useState<TripProposal[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [usedAdapters, setUsedAdapters] = useState<{
    hotels?: string;
    flights?: string;
    mock?: boolean;
    hotelAdaptersAttempted?: string[];
  }>();

  return (
    <main className="p-6 max-w-6xl">
      <SearchForm
        onSubmit={async (values: SearchFormValues) => {
          setIsLoading(true);
          setProposals([]);
          setUsedAdapters(undefined);
          try {
            const res = await fetch("/api/search", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(values),
            });
            const data = await res.json();

            if (data.status === "ok") {
              setProposals(data.proposals as TripProposal[]);
              setUsedAdapters(data.usedAdapters);
            } else {
              setProposals([]);
              setUsedAdapters(data.usedAdapters);
            }
          } catch {
            setProposals([]);
          } finally {
            setIsLoading(false);
          }
        }}
      />

      <ProposalsList proposals={proposals} isLoading={isLoading} usedAdapters={usedAdapters} />

      <div className="mt-8 text-xs text-muted-foreground">
        <div>Note: MVP bruger demo-/mock-tilbud. Scraping/adapters til rigtige udbydere kan kobles på senere.</div>
      </div>
    </main>
  );
}
