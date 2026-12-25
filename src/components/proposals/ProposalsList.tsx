import { useState, type ReactNode } from "react";
import { ProposalCard } from "@/components/proposal/ProposalCard";
import { ProposalComparison } from "@/components/proposal/ProposalComparison";
import { TripProposal } from "@/lib/types";
import { compareHotelRatings, pickTopKinds } from "@/lib/pickKinds";

export default function ProposalsList({ proposals, budget, renderSaveAction }: {
  proposals: TripProposal[];
  budget: number;
  renderSaveAction?: (proposal: TripProposal) => ReactNode;
}) {
  const [sort, setSort] = useState("match");
  const [highRating, setHighRating] = useState(false);
  const [direct, setDirect] = useState(false);
  const [nearBeach, setNearBeach] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);

  const visible = proposals.filter((p) => {
    const distance = p.hotel.beachDistanceKm;
    return (!highRating || (p.hotel.reviewCount > 0 && Number.isFinite(p.hotel.rating) && p.hotel.rating >= 9))
      && (!direct || p.flight.direct === true)
      && (!nearBeach || (typeof distance === "number" && Number.isFinite(distance) && distance >= 0 && distance <= 0.8));
  });
  const kinds = pickTopKinds(visible);
  const sorted = [...visible].sort(sort === "price" ? (a, b) => a.totalBasisDKK - b.totalBasisDKK
    : sort === "rating" ? compareHotelRatings : (a, b) => b.score - a.score);
  const compared = proposals.filter((p) => selection.includes(p.id)).slice(0, 3);
  const hiddenCompared = compared.filter(p => !visible.some(v => v.id === p.id)).length;

  function toggle(id: string) {
    const ids = compared.map((p) => p.id);
    setSelection(ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id].slice(0, 3));
  }

  return (
    <>
      <div className="travel-results-bar">
        <div>
          <h2 className="travel-results-title">Rejseforslag</h2>
          <p role="status">{visible.length} af {proposals.length} forslag vises</p>
        </div>
        <label className="travel-results-sort">
          Sortér forslag
          <select value={sort} onChange={(event) => setSort(event.currentTarget.value)}>
            <option value="match">Bedste match</option>
            <option value="price">Laveste basispris</option>
            <option value="rating">Højeste hotelbedømmelse</option>
          </select>
        </label>
      </div>
      <fieldset className="travel-result-filters">
        <legend>Vis kun forslag med</legend>
        <label><input type="checkbox" checked={highRating} onChange={(e) => setHighRating(e.target.checked)} /> Hotel 9+/10 med anmeldelser</label>
        <label><input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} /> Direkte fly</label>
        <label><input type="checkbox" checked={nearBeach} onChange={(e) => setNearBeach(e.target.checked)} /> Højst 800 m til stranden</label>
        <button type="button" onClick={() => { setHighRating(false); setDirect(false); setNearBeach(false); setSort("match"); }}>Nulstil filtre</button>
      </fieldset>
      {sorted.length === 0 && <p role="status" className="travel-search-help">Ingen forslag opfylder de valgte filtre. Nulstil eller tilpas filtrene.</p>}
      <p className="travel-search-help" aria-live="polite">{compared.length}/3 valgt til sammenligning{hiddenCompared > 0 ? ` · ${hiddenCompared} valgt forslag skjult af filtre.` : ""}{compared.length === 3 ? " – fjern et valg for at tilføje et nyt." : "."}</p>
      <div className="travel-cards">
        {sorted.map((proposal) => (
          <div className="travel-result-card" key={proposal.id}>
            <ProposalCard proposal={proposal} budget={budget}
              label={kinds.topMatch?.id === proposal.id ? "Bedste samlede match"
                : kinds.bestHotel?.id === proposal.id ? "Bedst anmeldt hotel"
                : kinds.cheapest?.id === proposal.id ? "Laveste basispris blandt viste forslag" : undefined}
            />
            <div className="travel-card-actions">
              <label><input type="checkbox" checked={compared.some((p) => p.id === proposal.id)}
                disabled={compared.length >= 3 && !compared.some((p) => p.id === proposal.id)}
                onChange={() => toggle(proposal.id)}
                aria-label={`Sammenlign ${proposal.hotel.name}`} /> Sammenlign</label>
              {renderSaveAction?.(proposal)}
            </div>
          </div>
        ))}
      </div>
      {compared.length >= 2 && <a className="travel-secondary" href="#sammenligning">Se sammenligning ↓</a>}
      {compared.length >= 2 && <ProposalComparison proposals={compared} />}
      {compared.length > 0 && <button type="button" className="travel-clear-comparison" onClick={() => setSelection([])}>Ryd sammenligning</button>}
    </>
  );
}
