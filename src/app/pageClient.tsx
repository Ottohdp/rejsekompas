"use client";

import { useState } from "react";
import SearchForm from "@/components/search/SearchForm";
import ProposalsList from "@/components/proposals/ProposalsList";
import { SearchFormValues } from "@/components/search/defaults";
import { TripProposal } from "@/lib/types";
import "./travel-layouts.css";

type SearchState =
  | { kind: "idle" | "loading" | "empty" | "error" }
  | { kind: "invalid"; message: string }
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
        const data = await res.json().catch(() => null);
        const message = typeof data?.error === "string" && data.error.length > 0
          ? data.error : "Tjek dine søgevalg, og prøv igen.";
        setSearch({ kind: "invalid", message });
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
    <main className="travel-app">
      <div className="travel-shell">
        <header className="travel-header">
          <p className="travel-eyebrow">FLY + HOTEL · REJSEPLANLÆGGER</p>
          <h1>Rejsekompas</h1>
          <p>Find en rejse, der passer til dine ønsker og dit budget.</p>
        </header>
        <div className="travel-workspace">
          <SearchForm onSubmit={submit} isSearching={search.kind === "loading"} />
          <section className="travel-results" aria-label="Søgeresultater">
            <p role="status" className="travel-status">
              {search.kind === "loading" && "Søger efter fly og hoteller …"}
              {search.kind === "empty" && "Ingen forslag matcher din søgning. Prøv en anden destination, andre datoer, et højere budget eller færre faste krav."}
              {search.kind === "results" && (search.proposals.every((p) => p.isDemo !== false)
                ? `Viser ${search.proposals.length} demoforslag, som ikke kan bookes.`
                : `Viser ${search.proposals.length} forslag.`)}
            </p>
            {search.kind === "idle" && (
              <div className="travel-idle">
                <p className="travel-eyebrow">DINE REJSEFORSLAG</p>
                <h2>Hvor vil du hen?</h2>
                <p>Vælg datoer og budget, og søg efter fly og hotel. Prøv f.eks. Gran Canaria.</p>
              </div>
            )}
            {search.kind === "error" && <p role="alert" className="travel-alert">Søgningen kunne ikke gennemføres. Prøv igen om lidt.</p>}
            {search.kind === "invalid" && <p role="alert" className="travel-alert">{search.message}</p>}
            {search.kind === "results" && <ProposalsList proposals={search.proposals} />}
          </section>
        </div>
      </div>
    </main>
  );
}
