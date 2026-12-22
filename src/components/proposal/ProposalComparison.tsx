import { TripProposal } from "@/lib/types";
import { formatDKK, formatDateShortDa, isPriceStale } from "@/lib/format";
import { weatherLabel } from "@/lib/weather";

function money(value: number | null | undefined) {
  return value != null && Number.isFinite(value) && value >= 0 ? formatDKK(value) : "Ikke oplyst";
}

export function ProposalComparison({ proposals }: { proposals: TripProposal[] }) {
  if (proposals.length < 2) return null;

  return (
    <section className="proposal-comparison" aria-labelledby="comparison-title" id="sammenligning">
      <h2 className="comparison-title" id="comparison-title">Sammenlign dine forslag</h2>
      <p className="comparison-subtitle">Basispriser for hele gruppen, før tillæg. Demoeksempler kan ikke bookes; prisobservationer er ikke bekræftet købbar pris.</p>
      <div className="comparison-selection-grid">
        {proposals.slice(0, 3).map((p) => {
          const isDemo = p.isDemo !== false || p.priceStatus !== "indicative" || !p.flight.quote || !p.hotel.quote;
          const stale = isPriceStale(p.fetchedAt);
          const ratingKnown = p.hotel.reviewCount > 0 && p.hotel.rating > 0 && Number.isFinite(p.hotel.rating);
          return (
            <div key={p.id} className="comparison-selection-card">
              <p className="comparison-label">{isDemo ? "Demoeksempel – ikke bookbart" : stale ? "Prisobservation – ikke aktuel" : "Prisobservation – ikke bekræftet købbar"}</p>
              <h3 className="comparison-dest">{p.destinationLabel}</h3>
              <p className="comparison-hotel">{p.hotel.name}</p>
              <dl className="comparison-selection-details">
                <div><dt>Samlet basispris</dt><dd className="comparison-price">{money(p.totalBasisDKK)}</dd></div>
                <div><dt>Fly i alt</dt><dd>{money(p.flightBasisDKKTotal)}</dd></div>
                <div><dt>Hotel i alt</dt><dd>{money(p.hotelBasisDKKTotal)}</dd></div>
                <div><dt>Bagage</dt><dd>{money(p.bagageDKKTotal)}</dd></div>
                <div><dt>Transfer</dt><dd>{money(p.transferDKKTotal)}</dd></div>
                <div><dt>Måltider</dt><dd>{money(p.mealsDKKTotal)}</dd></div>
                <div><dt>Afgifter</dt><dd>{money(p.localTaxesDKKTotal)}</dd></div>
                <div><dt>Rejseperiode</dt><dd>{formatDateShortDa(p.flight.departDate)} – {formatDateShortDa(p.flight.returnDepartDate)} · {p.nights} nætter</dd></div>
                <div><dt>Fly</dt><dd>{p.flight.airline} · {p.flight.direct ? "Direkte" : "Ikke direkte"}</dd></div>
                <div><dt>Hotel</dt><dd>{ratingKnown ? `${p.hotel.rating.toFixed(1)}/10 · ${p.hotel.reviewCount} anmeldelser` : "Bedømmelse ikke oplyst"}</dd></div>
                <div><dt>Nærhed til stranden</dt><dd>{p.hotel.beachDistanceKm != null && Number.isFinite(p.hotel.beachDistanceKm) && p.hotel.beachDistanceKm >= 0 ? `${p.hotel.beachDistanceKm} km` : "Ikke oplyst"}</dd></div>
                <div><dt>Pool</dt><dd>{p.hotel.pool ? "Ja" : isDemo ? "Nej" : "Ikke oplyst"}</dd></div>
                <div><dt>Vejr i perioden</dt><dd>{p.weather ? `${weatherLabel(p.weather.weathercode)} · ${Math.round(p.weather.temperatureMin)}°/${Math.round(p.weather.temperatureMax)}°` : "Ikke oplyst"}</dd></div>
                <div><dt>Priskilder</dt><dd>{isDemo ? "Illustrative demodata" : `${p.flight.quote?.provider} (fly) + ${p.hotel.quote?.provider} (hotel); separate køb`}</dd></div>
              </dl>
            </div>
          );
        })}
      </div>
    </section>
  );
}
