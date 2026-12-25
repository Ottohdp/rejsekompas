"use client";

import { useEffect, useRef, useState } from "react";
import { DestinationAtlas } from "@/components/atlas/DestinationAtlas";
import { atlasLeaves } from "@/components/atlas/leaves";
import { useSavedProposals, SavedProposals } from "@/components/proposals/SavedProposals";
import { defaultFormValues } from "@/components/search/defaults";
import { formatDKK } from "@/lib/format";
import SearchForm from "@/components/search/SearchForm";
import ProposalsList from "@/components/proposals/ProposalsList";
import SearchSkeleton from "@/components/proposal/SearchSkeleton";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { SearchFormValues } from "@/components/search/defaults";
import { TripProposal } from "@/lib/types";
import "./travel-layouts.css";

type SearchState =
  | { kind: "idle" | "loading" | "empty" | "error" }
  | { kind: "invalid"; message: string }
  | { kind: "results"; proposals: TripProposal[]; budget: number };

export default function HomePage({ apishPilotEnabled = false }: { apishPilotEnabled?: boolean }) {
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });
  const [view, setView] = useState<"search" | "discover" | "results" | "saved">("search");
  const [draft, setDraft] = useState<SearchFormValues>(defaultFormValues);
  const [submitted, setSubmitted] = useState<SearchFormValues>();
  const [destinationChoice, setDestinationChoice] = useState<{ name: string; id: string | undefined }>();
  const activeRequest = useRef<AbortController | null>(null);
  const { saved, isSaved, toggle, remove, clear, storageUnavailable, atLimit } = useSavedProposals(submitted ? { adults: submitted.travelersAdults, rooms: submitted.rooms } : undefined);
  useEffect(() => () => { activeRequest.current?.abort(); activeRequest.current = null; }, []);
  const tabs = [
    { id: "search", label: "Søg" },
    { id: "discover", label: "Opdag" },
    { id: "results", label: "Forslag" },
    { id: "saved", label: "Gemte" },
  ] as const;
  const summary = submitted && <div className="travel-query-summary">
    <strong>{submitted.fromAirportCode} → {submitted.destinationQuery.trim() || "Alle destinationer"}</strong>
    <span>{submitted.dateMode === "flex" ? "Fleksibelt: " : "Faste datoer: "}{submitted.departureDate} – {submitted.returnDate}{submitted.dateMode === "flex" ? ` (±${submitted.flexDays ?? 0} dage)` : ""} · {submitted.travelersAdults} voksne · {submitted.rooms} {submitted.rooms === 1 ? "værelse" : "værelser"} · {formatDKK(submitted.budgetBasisFlightHotelDKK)} i basisbudget</span>
    {JSON.stringify(draft) !== JSON.stringify(submitted) && <p role="status">Søgevalg ændret – søg igen for at opdatere forslagene.</p>}
  </div>;

  async function submit(values: SearchFormValues) {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setSubmitted(values);
    setSearch({ kind: "loading" });
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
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
      <div className="travel-shell">
          <header className="travel-header">
            <span className="travel-brand">
              <svg aria-hidden="true" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14.5" fill="none" stroke="currentColor"/><path fill="currentColor" d="m24 7-5 12-10 8 4-13Z"/></svg>
              Rejsekompas
            </span>
            <span className="travel-eyebrow">Fly + hotel</span>
          </header>
          <nav className="travel-nav" aria-label="Rejsekompas">
            {tabs.map((tab) => <button key={tab.id} type="button" aria-current={view === tab.id ? "page" : undefined} onClick={() => setView(tab.id)}>{tab.label}{tab.id === "saved" && saved.length > 0 ? ` (${saved.length})` : ""}</button>)}
          </nav>
      </div>
      <div className="solkyst" hidden={view !== "search"}>
        <div className="travel-shell">
          <div className="solkyst-intro">
            <p className="travel-eyebrow">Rejseplanlægger</p>
            <h1>Find din <em>næste rejse.</em></h1>
            <p>Sæt en dato og et budget, og find fly og hotel til din næste tur.</p>
          </div>
          <div className="solkyst-art" aria-hidden="true" />
          <SearchForm onSubmit={submit} onDraftChange={setDraft} destinationChoice={destinationChoice} isSearching={search.kind === "loading"} apishPilotEnabled={apishPilotEnabled} />
          <div className="solkyst-feedback">
            {search.kind !== "results" && summary}
            {search.kind === "loading" ? (
              <><p role="status">Søger efter fly og hoteller …</p><div aria-hidden="true"><SearchSkeleton count={3} /></div></>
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
      {view === "discover" && <section className="travel-shell travel-panel">
        <p className="travel-eyebrow">01 · Inspiration</p>
        <h1 className="travel-page-title">Opdag din næste destination.</h1>
        <p>Originale illustrationer af 11 destinationer – vælg et sted og udforsk med dine egne datoer.</p>
        <DestinationAtlas onChoose={(name) => {
          const leaf = atlasLeaves.find((entry) => entry.title === name);
          setDestinationChoice({ name, id: leaf?.id });
          setView("search");
        }} />
      </section>}
      {search.kind === "results" && (
        <section id="rejseforslag" className="travel-shell travel-results" aria-label="Søgeresultater" hidden={view !== "search" && view !== "results"}>
          {summary}
          <ProposalsList proposals={search.proposals} budget={search.budget} renderSaveAction={(proposal) => <button className="travel-secondary" type="button" aria-pressed={isSaved(proposal)} disabled={atLimit && !isSaved(proposal)} onClick={() => toggle(proposal)}>{isSaved(proposal) ? "Gemt ✓" : "Gem forslag"}</button>} />
        </section>
      )}
      {view === "results" && search.kind !== "results" && <section className="travel-shell travel-panel">
        <p className="travel-eyebrow">02 · Sammenlign</p>
        <h1 className="travel-page-title">Dine rejseforslag</h1>
        {summary}
        <p>{search.kind === "loading" ? "Din søgning er i gang." : search.kind === "empty" ? "Ingen forslag matcher denne søgning." : "Søg efter fly og hotel for at finde rejseforslag."}</p>
        <button type="button" className="travel-secondary" onClick={() => setView("search")}>Tilbage til søgning</button>
      </section>}
      {view === "saved" && <section className="travel-shell travel-panel">
        <p className="travel-eyebrow">03 · Din rejsemappe</p>
        <h1 className="travel-page-title">Gemte rejser</h1>
        <SavedProposals saved={saved} onRemove={remove} onClear={() => { if (window.confirm("Vil du fjerne alle gemte rejser fra denne enhed?")) clear(); }} storageUnavailable={storageUnavailable} />
        {saved.length === 0 && <button className="travel-secondary" type="button" onClick={() => setView("search")}>Find rejser</button>}
      </section>}
    </main>
    </ErrorBoundary>
  );
}
