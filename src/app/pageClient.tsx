"use client";

import { useEffect, useRef, useState } from "react";
import SearchForm from "@/components/search/SearchForm";
import ProposalsList from "@/components/proposals/ProposalsList";
import SearchSkeleton from "@/components/proposal/SearchSkeleton";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { defaultFormValues, SearchFormValues } from "@/components/search/defaults";
import { formatDKK } from "@/lib/format";
import { TripProposal } from "@/lib/types";
import "./travel-layouts.css";

type SearchState =
  | { kind: "idle" | "loading" | "empty" | "error" }
  | { kind: "invalid"; message: string }
  | { kind: "results"; proposals: TripProposal[]; budget: number };

export default function HomePage() {
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });

  const [draft, setDraft] = useState<SearchFormValues>(defaultFormValues);
  const [submitted, setSubmitted] = useState<SearchFormValues>();
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
  }, []);

  const summary = submitted && <div className="travel-search-help">
    <p><strong>Søgning:</strong> {submitted.fromAirportCode} → {submitted.destinationQuery.trim() || "Alle destinationer"} · {submitted.departureDate} – {submitted.returnDate}{submitted.dateMode === "flex" ? ` (±${submitted.flexDays ?? 0} dage)` : ""} · {submitted.travelersAdults} voksne · {submitted.rooms} {submitted.rooms === 1 ? "værelse" : "værelser"} · {formatDKK(submitted.budgetBasisFlightHotelDKK)} i basisbudget</p>
    {JSON.stringify(draft) !== JSON.stringify(submitted) && <p role="status">Søgevalg ændret – søg igen for at se nye forslag.</p>}
  </div>;

  async function submit(values: SearchFormValues) {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    const body = JSON.stringify(values);
    setSubmitted(JSON.parse(body) as SearchFormValues);
    setSearch({ kind: "loading" });
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: controller.signal,
      });
      if (res.status === 400) {
        const data = await res.json().catch(() => null);
        const message = typeof data?.error === "string" && data.error.length > 0
          ? data.error : "Tjek dine søgevalg, og prøv igen.";
        if (!controller.signal.aborted) setSearch({ kind: "invalid", message });
        return;
      }
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      if (!Array.isArray(data.proposals)) throw new Error("Invalid search response");
      if (data.status !== "ok" && data.status !== "data_utilgængelig") throw new Error("Invalid search status");
      if (controller.signal.aborted) return;
      setSearch(data.proposals.length > 0
        ? { kind: "results", proposals: data.proposals, budget: values.budgetBasisFlightHotelDKK }
        : { kind: "empty" });
    } catch {
      if (!controller.signal.aborted) setSearch({ kind: "error" });
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  return (
    <ErrorBoundary>
      <main className="travel-app">
      <div className="solkyst">
        <div className="travel-shell">
          <header className="travel-header">
            <span className="travel-brand">
              <svg aria-hidden="true" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14.5" fill="none" stroke="currentColor"/><path fill="currentColor" d="m24 7-5 12-10 8 4-13Z"/></svg>
              Rejsekompas
            </span>
            <span className="travel-eyebrow">Fly + hotel</span>
          </header>
          <div className="solkyst-intro">
            <p className="travel-eyebrow">Rejseplanlægger</p>
            <h1>Find din <em>næste rejse.</em></h1>
            <p>Sæt en dato og et budget, og find fly og hotel til din næste tur.</p>
          </div>
          <div className="solkyst-art" aria-hidden="true" />
          <SearchForm onSubmit={submit} onDraftChange={setDraft} isSearching={search.kind === "loading"} />
          <div className="solkyst-feedback">
            {search.kind !== "results" && summary}
            {search.kind === "loading" ? (
              <>
                <p role="status" className="travel-status">Søger efter fly og hoteller …</p>
                <div aria-hidden="true"><SearchSkeleton count={3} /></div>
              </>
            ) : (
              <>
                <p role="status" className="travel-status">
                  {search.kind === "empty" && "Ingen forslag matcher din søgning. Prøv en anden destination, andre datoer, et højere budget eller færre faste krav."}
                  {search.kind === "results" && (search.proposals.every((p) => p.isDemo !== false)
                    ? `Viser ${search.proposals.length} demoforslag, som ikke kan bookes.`
                    : `Viser ${search.proposals.length} forslag.`)}

                </p>
              </>
            )}
            {search.kind === "error" && <p role="alert" className="travel-alert">Søgningen kunne ikke gennemføres. Prøv igen om lidt.</p>}
            {search.kind === "invalid" && <p role="alert" className="travel-alert">{search.message}</p>}
            {search.kind === "results" && <a href="#rejseforslag">Se rejseforslag <span aria-hidden="true">↓</span></a>}
          </div>
        </div>
      </div>
      {search.kind === "results" && (
        <section id="rejseforslag" className="travel-shell travel-results" aria-label="Søgeresultater">
          {summary}
          <ProposalsList proposals={search.proposals} budget={search.budget} />
        </section>
      )}
    </main>
    </ErrorBoundary>
  );
}
