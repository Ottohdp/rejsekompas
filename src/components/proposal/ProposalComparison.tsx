import { TripProposal } from "@/lib/types";
import { formatDKK, formatDateShortDa } from "@/lib/format";
import { weatherLabel } from "@/lib/weather";

export function ProposalComparison({ proposals }: { proposals: TripProposal[] }) {
  if (proposals.length === 0) return null;

  return (
    <section className="proposal-comparison">
      <h2 className="comparison-title">Sammenlign dine forslag</h2>
      <p className="comparison-subtitle">
        Se forskellene på pris, vejr og rejsetid side om side.
      </p>

      <div className="comparison-grid">
        {/* Kolonnehoveder: ét pr. forslag */}
        <div className="comparison-col comparison-header">
          <span className="comparison-label">Detalje</span>
        </div>
        {proposals.map((p, i) => (
          <div
            key={p.id}
            className={`comparison-col comparison-proposal ${i === 0 ? "comparison-highlight" : ""}`}
          >
            <div className="comparison-badge">
              {i === 0 ? "Anbefalet" : i === 1 ? "Alternativ" : `Forslag ${i + 1}`}
            </div>
            <h3 className="comparison-dest">{p.destinationLabel}</h3>
            <p className="comparison-hotel">{p.hotel.name}</p>
          </div>
        ))}
      </div>

      {/* Rækker: én pr. detalje */}
      <div className="comparison-rows">
        {/* Pris */}
        <div className="comparison-row">
          <span className="comparison-label">Samlet basispris</span>
          {proposals.map((p) => (
            <span key={p.id} className="comparison-value price">
              {formatDKK(p.totalBasisDKK)}
            </span>
          ))}
        </div>

        {/* Vejr */}
        <div className="comparison-row">
          <span className="comparison-label">Vejr i perioden</span>
          {proposals.map((p) => (
            <span key={p.id} className="comparison-value weather">
              {p.weather
                ? `${weatherLabel(p.weather.weathercode)} · ${Math.round(p.weather.temperatureMin)}°/${Math.round(p.weather.temperatureMax)}°`
                : "Vejrdata ikke tilgængelig"}
            </span>
          ))}
        </div>

        {/* Fly */}
        <div className="comparison-row">
          <span className="comparison-label">Fly</span>
          {proposals.map((p) => (
            <span key={p.id} className="comparison-value">
              {p.flight.airline} · {p.flight.direct ? "Direkte" : "1+ stop"}
            </span>
          ))}
        </div>

        {/* Datoer */}
        <div className="comparison-row">
          <span className="comparison-label">Rejseperiode</span>
          {proposals.map((p) => (
            <span key={p.id} className="comparison-value">
              {formatDateShortDa(p.flight.departDate)} –{" "}
              {formatDateShortDa(p.flight.returnDepartDate)} · {p.nights} nætter
            </span>
          ))}
        </div>

        {/* Hotel */}
        <div className="comparison-row">
          <span className="comparison-label">Hotel</span>
          {proposals.map((p) => (
            <span key={p.id} className="comparison-value">
              {p.hotel.rating.toFixed(1)}/10 · {p.hotel.reviewCount} anmeldelser
            </span>
          ))}
        </div>

        {/* Pool */}
        <div className="comparison-row">
          <span className="comparison-label">Pool</span>
          {proposals.map((p) => (
            <span key={p.id} className="comparison-value">
              {p.hotel.pool ? "Ja" : "Nej"}
            </span>
          ))}
        </div>

        {/* Score */}
        <div className="comparison-row">
          <span className="comparison-label">Samlet score</span>
          {proposals.map((p) => (
            <span key={p.id} className="comparison-value score">
              {(p.score * 100).toFixed(0)} %
            </span>
          ))}
        </div>
      </div>

      <div className="comparison-actions">
        {proposals.map((p) => {
          const href =
            p.flight.bookingUrl &&
            !p.flight.bookingUrl.includes("example.com")
              ? p.flight.bookingUrl
              : null;
          if (!href) return null;
          return (
            <a
              key={p.id}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="comparison-cta"
            >
              Book {p.hotel.name}
            </a>
          );
        })}
      </div>
    </section>
  );
}
