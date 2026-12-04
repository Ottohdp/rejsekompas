"use client";

import { useState } from "react";
import SearchForm from "@/components/search/SearchForm";
import ProposalsList from "@/components/proposals/ProposalsList";
import { SearchFormValues } from "@/components/search/defaults";
import { TripProposal } from "@/lib/types";

type SearchState =
  | { kind: "idle" | "loading" | "empty" | "error" | "invalid" }
  | { kind: "results"; proposals: TripProposal[] };

export default function HomePage() {
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });

  async function submit(values: SearchFormValues) {
    if (search.kind === "loading") return;
    setSearch({ kind: "loading" });
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (res.status === 400) {
        setSearch({ kind: "invalid" });
        return;
      }
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      if (!Array.isArray(data.proposals)) throw new Error("Invalid search response");
      if (data.status !== "ok" && data.status !== "data_utilgængelig") throw new Error("Invalid search status");
      setSearch(data.proposals.length > 0
        ? { kind: "results", proposals: data.proposals }
        : { kind: "empty" });
    } catch {
      setSearch({ kind: "error" });
    }
  }

  return (
    <main className="p-6 max-w-6xl">
      <SearchForm onSubmit={submit} isSearching={search.kind === "loading"} />
      <div role="status" className="mt-4 text-sm">
        {search.kind === "loading" && "Søger efter fly og hoteller …"}
        {search.kind === "empty" && "Ingen forslag matcher din søgning. Prøv en anden destination, andre datoer eller et højere budget."}
        {search.kind === "results" && `Viser ${search.proposals.length} forslag.`}
      </div>
      {search.kind === "error" && <p role="alert" className="mt-4">Søgningen kunne ikke gennemføres. Prøv igen om lidt.</p>}
      {search.kind === "invalid" && <p role="alert" className="mt-4">Tjek afrejselufthavn, datoer, antal rejsende og budget, og søg igen.</p>}
      {search.kind === "results" && <ProposalsList proposals={search.proposals} />}
    </main>
  );
}
