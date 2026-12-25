"use client";

import { useEffect, useRef, useState } from "react";
import { formatDKK } from "@/lib/format";
import type { TripProposal } from "@/lib/types";
import { MAX_SAVED, SAVED_KEY, parseSaved, proposalKey, toSaved, type SavedProposal, type SavedGroup } from "./savedProposals";

export function useSavedProposals(group?: SavedGroup) {
  const [saved, setSaved] = useState<SavedProposal[]>([]);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const current = useRef<SavedProposal[]>([]);
  useEffect(() => {
    const read = () => {
      try {
        current.current = parseSaved(window.localStorage.getItem(SAVED_KEY));
        setSaved(current.current);
        setStorageUnavailable(false);
      } catch {
        setStorageUnavailable(true);
      }
    };
    read();
    const update = (event: StorageEvent) => { if (event.key === SAVED_KEY || event.key === null) read(); };
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);

  function update(next: SavedProposal[]) {
    current.current = next;
    setSaved(next);
    try {
      window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      setStorageUnavailable(false);
    } catch { setStorageUnavailable(true); }
  }
  function remove(key: string) { update(current.current.filter((item) => item.key !== key)); }
  function toggle(proposal: TripProposal) {
    const key = proposalKey(proposal, group);
    if (current.current.some((item) => item.key === key)) return remove(key);
    const item = toSaved(proposal, Date.now(), group);
    if (item && current.current.length < MAX_SAVED) update([item, ...current.current]);
  }
  return {
    saved, storageUnavailable, toggle, remove, clear: () => update([]),
    isSaved: (proposal: TripProposal) => saved.some((item) => item.key === proposalKey(proposal, group)),
    atLimit: saved.length >= MAX_SAVED,
  };
}

export function SavedProposals({ saved, onRemove, onClear, storageUnavailable = false }: {
  saved: SavedProposal[];
  onRemove: (key: string) => void;
  onClear: () => void;
  storageUnavailable?: boolean;
}) {
  return (
    <section className="travel-results" aria-label="Gemte rejser">
      <div className="travel-results-bar">
        <h2 className="travel-results-title">Min ønskeliste</h2>
        {!!saved.length && <button className="travel-secondary-btn" type="button" onClick={onClear}>Ryd ønskeliste</button>}
      </div>
      <p className="travel-search-help">Gemt på denne enhed. Rejserne er ikke booket, og tidligere basispriser er ikke aktuelle tilbud. Søg igen for at kontrollere priser og tilgængelighed.</p>
      {storageUnavailable && <p role="status" className="travel-alert">Lokal lagring er ikke tilgængelig. Ønskelisten kan forsvinde, når du genindlæser.</p>}
      {!saved.length && <p className="travel-search-help">Ingen gemte rejser endnu. Gem et forslag fra dine søgeresultater for at huske det.</p>}
      {saved.length >= MAX_SAVED && <p role="status">Ønskelisten har nået grænsen på {MAX_SAVED} rejser. Fjern en, før du gemmer flere.</p>}
      <div className="travel-cards">
        {saved.map((item) => (
          <article key={item.key} className="travel-card travel-card-body">
            <div className="travel-card-flags"><span>{item.demo ? "Demo · ikke bookbar" : "Tidligere pris · ikke booket"}</span></div>
            <h3 className="travel-results-title">{item.destination}</h3>
            <p>{item.hotel}</p>
            <p className="travel-card-dates">{item.departure} – {item.returnDate}</p>
            <p className="travel-card-meta">Tidligere basispris for gruppen: <strong>{formatDKK(item.total)}</strong></p>
            <p className="travel-card-meta">{item.group ? `${item.group.adults} voksne · ${item.group.rooms} ${item.group.rooms === 1 ? "værelse" : "værelser"}` : "Rejsegruppe ikke oplyst"}</p>
            <p className="travel-card-meta">Gemt {new Date(item.savedAt).toLocaleDateString("da-DK")}</p>
            <button type="button" className="travel-secondary-btn" aria-label={`Fjern ${item.hotel} fra ønskeliste`} onClick={() => onRemove(item.key)}>Fjern</button>
          </article>
        ))}
      </div>
    </section>
  );
}
