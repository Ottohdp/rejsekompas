import { TripProposal } from "@/lib/types";
import { formatDKK, formatDateShortDa, isPriceStale } from "@/lib/format";
import { weatherLabel } from "@/lib/weather";

const cost = (value: number | null | undefined) => typeof value === "number" && Number.isFinite(value) && value >= 0
  ? formatDKK(value) : "Ikke oplyst";

export function ProposalComparison({ proposals }: { proposals: TripProposal[] }) {
  const selected = proposals.slice(0, 3);
  if (selected.length < 2) return null;
  const isDemo = (p: TripProposal) => p.isDemo !== false || p.priceStatus !== "indicative" || !p.flight.quote || !p.hotel.quote;
  const rows: Array<[string, (p: TripProposal) => string]> = [
    ["Status", (p) => isDemo(p) ? "Demo – ikke bookbart" : isPriceStale(p.fetchedAt) ? "Prisobservation – ikke aktuel" : "Prisobservation – ikke bekræftet købbar"],
    ["Samlet basispris", (p) => cost(p.totalBasisDKK)],
    ["Fly i alt", (p) => cost(p.flightBasisDKKTotal)],
    ["Hotel i alt", (p) => cost(p.hotelBasisDKKTotal)],
    ["Bagage", (p) => cost(p.bagageDKKTotal)],
    ["Transfer", (p) => cost(p.transferDKKTotal)],
    ["Måltider", (p) => cost(p.mealsDKKTotal)],
    ["Afgifter", (p) => cost(p.localTaxesDKKTotal)],
    ["Fly", (p) => `${p.flight.airline} · ${p.flight.direct === true ? "Direkte" : "Ikke direkte"}`],
    ["Rejseperiode", (p) => `${formatDateShortDa(p.flight.departDate)} – ${formatDateShortDa(p.flight.returnDepartDate)} · ${p.nights} nætter`],
    ["Hotelbedømmelse", (p) => p.hotel.reviewCount > 0 && p.hotel.rating > 0 && Number.isFinite(p.hotel.rating) ? `${p.hotel.rating.toFixed(1)}/10 · ${p.hotel.reviewCount} anmeldelser` : "Ingen anmeldelser oplyst"],
    ["Pool", (p) => p.hotel.pool === true ? "Ja" : isDemo(p) ? "Nej" : "Ikke oplyst"],
    ["Strand", (p) => typeof p.hotel.beachDistanceKm === "number" && Number.isFinite(p.hotel.beachDistanceKm) && p.hotel.beachDistanceKm >= 0 ? `${Math.round(p.hotel.beachDistanceKm * 1000)} m` : "Ikke oplyst"],
    ["Vejr i perioden", (p) => p.weather ? `${weatherLabel(p.weather.weathercode)} · ${Math.round(p.weather.temperatureMin)}°/${Math.round(p.weather.temperatureMax)}°` : "Vejrdata ikke tilgængelig"],
    ["Priskilder", (p) => isDemo(p) ? "Illustrative demodata" : `${p.flight.quote?.provider} (fly) + ${p.hotel.quote?.provider} (hotel); separate køb`],
    ["Samlet score", (p) => `${(p.score * 100).toFixed(0)} %`],
  ];
  return (
    <section className="proposal-comparison" aria-labelledby="comparison-heading" id="sammenligning">
      <h2 id="comparison-heading" className="comparison-title">Sammenlign dine forslag</h2>
      <p className="comparison-subtitle">Basispris og tillæg for hele gruppen. Ukendte tillæg er ikke medregnet.</p>
      <div className="comparison-table-wrap" tabIndex={0} role="region" aria-label="Sammenligningstabel – rul vandret på små skærme">
        <table className="comparison-table">
          <thead><tr><th scope="col">Detalje</th>{selected.map((p) => <th scope="col" key={p.id}><span className="comparison-dest">{p.destinationLabel}</span><br/><span className="comparison-hotel">{p.hotel.name}</span></th>)}</tr></thead>
          <tbody>{rows.map(([label, getValue]) => <tr key={label}><th scope="row">{label}</th>{selected.map((p) => <td key={p.id}>{getValue(p)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
