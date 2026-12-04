"use client";

import React, { useMemo } from "react";
import { ProposalCard } from "@/components/proposal/ProposalCard";
import { TripProposal } from "@/lib/types";
import { pickTopKinds } from "@/lib/pickKinds";

export default function ProposalsList({
  proposals,
  isLoading,
  usedAdapters,
}: {
  proposals: TripProposal[];
  isLoading: boolean;
  usedAdapters?: {
    hotels?: string;
    flights?: string;
    mock?: boolean;
    hotelAdaptersAttempted?: string[];
  };
}) {
  const kinds = useMemo(() => pickTopKinds(proposals), [proposals]);

  const dataSource = useMemo(() => {
    if (!usedAdapters) return null;
    if (usedAdapters.mock) return { label: "Mock-data", kind: "mock" };
    if (usedAdapters.hotels === "makcorps") return { label: "Makcorps", kind: "api" };
    if (usedAdapters.hotels === "headless-hotel-scraper") return {
      label: "Scraping",
      kind: "scraping",
    };
    if (usedAdapters.hotels) return { label: usedAdapters.hotels, kind: "api" };
    return null;
  }, [usedAdapters]);

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <div className="text-lg font-bold">Forslag</div>
        {dataSource && (
          <span
            className={`text-xs font-medium uppercase tracking-wider px-2 py-1 rounded border ${
              dataSource.kind === "mock"
                ? "text-muted-foreground border-border bg-muted"
                : "text-foreground border-border bg-background"
            }`}
          >
            Data: {dataSource.label}
          </span>
        )}
      </div>
      <div className="text-sm text-muted-foreground mt-1">
        {isLoading ? "Henter og kombinerer..." : `Viser ${proposals.length} forslag.`}
      </div>

      {proposals.length === 0 && !isLoading ? (
        <div className="mt-4 border border-border rounded-xl p-4 bg-card text-muted-foreground">
          Data utilgængelige for de valgte datoer i MVP. Prøv venligst datoerne i demo-grid eller ændr destination.
        </div>
      ) : null}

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
