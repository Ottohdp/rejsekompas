import { useState } from "react";
import { ProposalCard } from "@/components/proposal/ProposalCard";
import { ProposalComparison } from "@/components/proposal/ProposalComparison";
import { TripProposal } from "@/lib/types";
import { compareHotelRatings, pickTopKinds } from "@/lib/pickKinds";

const MAX_COMPARISON = 3;

export default function ProposalsList({ proposals, budget }: { proposals: TripProposal[]; budget: number }) {
  const [sort, setSort] = useState("match");
  const [rating, setRating] = useState(false);
  const [direct, setDirect] = useState(false);
  const [nearBeach, setNearBeach] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selected = selectedIds.flatMap(id => proposals.find(p => p.id === id) ?? []);
  const visible = proposals.filter(p =>
    (!rating || (p.hotel.reviewCount > 0 && Number.isFinite(p.hotel.rating) && p.hotel.rating >= 9)) &&
    (!direct || p.flight.direct === true) &&
    (!nearBeach || (p.hotel.beachDistanceKm != null && p.hotel.beachDistanceKm >= 0 && p.hotel.beachDistanceKm <= 0.8)));
  const kinds = pickTopKinds(visible);
  const sorted = sort === "price"
    ? [...visible].sort((a, b) => a.totalBasisDKK - b.totalBasisDKK)
    : sort === "rating"
      ? [...visible].sort(compareHotelRatings)
      : visible;

  return (
    <>
      <div className="travel-results-bar">
        <h2 className="travel-results-title">Gå på opdagelse</h2>
        {proposals.length > 1 && (
          <label className="travel-results-sort">
            Sortér forslag
            <select value={sort} onChange={(event) => setSort(event.currentTarget.value)}>
              <option value="match">Bedste match</option>
              <option value="price">Laveste basispris</option>
              <option value="rating">Højeste hotelbedømmelse</option>
            </select>
          </label>
        )}
      </div>
      {proposals.length > 1 && (
        <div className="travel-local-refine">
          <fieldset>
            <legend>Filtrér viste forslag</legend>
            <div className="travel-local-filters">
              <label><input type="checkbox" checked={rating} onChange={e => setRating(e.target.checked)} /> Hotelbedømmelse 9+</label>
              <label><input type="checkbox" checked={direct} onChange={e => setDirect(e.target.checked)} /> Direkte fly</label>
              <label><input type="checkbox" checked={nearBeach} onChange={e => setNearBeach(e.target.checked)} /> Højst 800 m til stranden</label>
            </div>
          </fieldset>
          <p>Viser {visible.length} af {proposals.length} forslag. Filtre kræver ingen ny søgning.</p>
          <p role="status" id="comparison-status">{selected.length} af {MAX_COMPARISON} valgt til sammenligning. {selected.length === MAX_COMPARISON ? "Fjern et valg for at tilføje et andet." : selected.length < 2 ? "Vælg mindst to." : "Dine valg beholdes, også når du sorterer eller filtrerer."}</p>
          {selected.length >= 2 && <a className="travel-compare-link" href="#sammenligning">Se sammenligning ↓</a>}
          {selected.length > 0 && <button className="travel-compare-choice" type="button" onClick={() => setSelectedIds([])}>Ryd valg</button>}
        </div>
      )}
      {visible.length === 0 && <p className="travel-search-help">Ingen viste forslag matcher filtrene. Fjern et eller flere filtre for at se forslagene igen.</p>}
      <div className="travel-cards">
        {sorted.map((proposal) => {
          const checked = selectedIds.includes(proposal.id);
          return (
            <div className="travel-card-entry" key={proposal.id}>
              <ProposalCard proposal={proposal} budget={budget}
                label={kinds.topMatch?.id === proposal.id ? "Bedste samlede match"
                  : kinds.bestHotel?.id === proposal.id ? "Bedst anmeldt hotel"
                  : kinds.cheapest?.id === proposal.id ? "Laveste basispris blandt viste forslag" : undefined}
              />
              {proposals.length > 1 && <button type="button" className="travel-compare-choice" aria-pressed={checked}
                aria-label={`Sammenlign ${proposal.hotel.name} i ${proposal.destinationLabel}`}
                aria-describedby="comparison-status" disabled={!checked && selected.length >= MAX_COMPARISON}
                onClick={() => setSelectedIds(ids => ids.includes(proposal.id) ? ids.filter(id => id !== proposal.id) : ids.filter(id => proposals.some(p => p.id === id)).length < MAX_COMPARISON ? [...ids, proposal.id] : ids)}>
                {checked ? "✓ Valgt til sammenligning" : "+ Sammenlign"}
              </button>}
            </div>
          );
        })}
      </div>
      {selected.length >= 2 && <ProposalComparison proposals={selected} />}
    </>
  );
}
