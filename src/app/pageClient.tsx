"use client";

import { useState } from "react";
import SearchForm from "@/components/search/SearchForm";
import ProposalsList, { type LayoutOption } from "@/components/proposals/ProposalsList";
import { SearchFormValues } from "@/components/search/defaults";
import { TripProposal } from "@/lib/types";
import "./travel-layouts.css";

const layouts = [
  { id: "compare", letter: "A", name: "Sammenligning", description: "Sammenlign pris og kvalitet" },
  { id: "gallery", letter: "B", name: "Rejsegalleri", description: "Find inspiration i postkort" },
  { id: "budget", letter: "C", name: "Budgetoverblik", description: "Start med den laveste pris" },
] as const;

type SearchState =
  | { kind: "idle" | "loading" | "empty" | "error" | "invalid" }
  | { kind: "results"; proposals: TripProposal[]; budget: number };

export default function HomePage() {
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });
  const [layout, setLayout] = useState<LayoutOption>("compare");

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
        ? { kind: "results", proposals: data.proposals, budget: values.budgetBasisFlightHotelDKK }
        : { kind: "empty" });
    } catch {
      setSearch({ kind: "error" });
    }
  }

  return (
    <main className="travel-app" data-layout={layout}>
      <div className="travel-shell">
        <header className="travel-header">
          <div>
            <p className="travel-eyebrow">FLY + HOTEL · REJSEPLANLÆGGER</p>
            <h1>Rejsekompas</h1>
            <p>Find en rejse, der passer til dine ønsker og dit budget.</p>
          </div>
          <div className="travel-layout-selector" role="group" aria-label="Vælg layoutforslag">
            {layouts.map(({ id, letter, name, description }) => (
              <button key={id} type="button" aria-pressed={layout === id} onClick={() => setLayout(id)}>
                <span aria-hidden="true">{letter}</span>
                <strong>{name}</strong>
                <small>{description}</small>
              </button>
            ))}
          </div>
        </header>
        <div className="travel-workspace">
          <SearchForm onSubmit={submit} isSearching={search.kind === "loading"} />
          <section className="travel-results" aria-label="Søgeresultater">
            <p role="status" className="travel-status">
              {search.kind === "loading" && "Søger efter fly og hoteller …"}
              {search.kind === "empty" && "Ingen forslag matcher din søgning. Prøv en anden destination, andre datoer eller et højere budget."}
              {search.kind === "results" && `Viser ${search.proposals.length} forslag.`}
            </p>
            {search.kind === "idle" && (
              <div className="travel-idle">
                <p className="travel-eyebrow">DINE REJSEFORSLAG</p>
                <h2>Hvor vil du hen?</h2>
                <p>Vælg datoer og budget, og søg efter fly og hotel. Prøv f.eks. Gran Canaria.</p>
              </div>
            )}
            {search.kind === "error" && <p role="alert" className="travel-alert">Søgningen kunne ikke gennemføres. Prøv igen om lidt.</p>}
            {search.kind === "invalid" && <p role="alert" className="travel-alert">Tjek afrejselufthavn, datoer, antal rejsende og budget, og søg igen.</p>}
            {search.kind === "results" && <ProposalsList proposals={search.proposals} layout={layout} budget={search.budget} />}
          </section>
        </div>
      </div>
    </main>
  );
}
