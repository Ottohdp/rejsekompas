import { atlasLeaves } from "@/components/atlas/leaves";
import { TripProposal } from "@/lib/types";
import { formatDateShortDa, formatDKK, formatClockTimeDa, isPriceStale } from "@/lib/format";
import { weatherLabel } from "@/lib/weather";

function providerLink(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && url.hostname !== "example.com") return url.href;
  } catch {
    // Missing or malformed provider URL.
  }
  return null;
}

export function ProposalCard({ proposal, label, budget }: {
  budget?: number;
  proposal: TripProposal;
  label?: string;
}) {
  const leaf = atlasLeaves.find((entry) => entry.id === proposal.destinationId);
  const directText = proposal.flight.direct ? "Direkte fly" : "Ikke direkte";
  const isDemo = proposal.isDemo !== false || proposal.priceStatus !== "indicative" ||
    !proposal.flight.quote || !proposal.hotel.quote;
  const stale = isPriceStale(proposal.fetchedAt);
  const canLink = !isDemo && !stale;
  const links = !canLink
    ? []
    : [
        { label: "Se fly hos udbyderen", href: providerLink(proposal.flight.bookingUrl) },
        { label: "Se hotel hos udbyderen", href: providerLink(proposal.hotel.bookingUrl) },
      ].filter((link): link is { label: string; href: string } => link.href !== null);

  return (
    <article className="travel-card">
      <div className="travel-postcard" style={leaf ? { backgroundImage: `url(/atlas/${leaf.slug}.svg), url(/postcard.svg)` } : undefined}>
        <span>REJSEKOMPAS / POSTKORT</span>
        <p>{proposal.destinationLabel}</p>
        <small>Illustration · ikke et hotelbillede</small>
      </div>
      <div className="travel-card-body">
        <div className="travel-card-flags">
          {label && <span>{label}</span>}
          {isDemo
            ? <small>Demoeksempel <span>– ikke bookbart</span></small>
            : <small>Prisobservation <span>– ikke bekræftet købbar</span></small>}
        </div>
        <div className="travel-card-overview">
          <div className="travel-card-title">
            <h3>{proposal.hotel.name}</h3>
            <div className="travel-card-meta">
              {proposal.hotel.reviewCount > 0 && proposal.hotel.rating > 0
                ? <><strong>{proposal.hotel.rating.toFixed(1)}/10</strong> · {proposal.hotel.reviewCount} anmeldelser</>
                : <span>Bedømmelse ikke oplyst</span>}
            </div>
          </div>
          <div className="travel-card-dates">
            <strong>{proposal.nights} nætter</strong>
            <p>{formatDateShortDa(proposal.flight.departDate)} – {formatDateShortDa(proposal.flight.returnDepartDate)}</p>
            <p>{directText} · Pool: {proposal.hotel.pool ? "ja" : isDemo ? "nej" : "ikke oplyst"}</p>
          </div>
          {proposal.weather && (
            <div className="travel-card-weather">
              <span>{weatherLabel(proposal.weather.weathercode)}</span>
              <span>
                {Math.round(proposal.weather.temperatureMin)}° / {Math.round(proposal.weather.temperatureMax)}°
              </span>
              <span>{proposal.weather.precipitationSum.toFixed(0)} mm nedbør</span>
            </div>
          )}
          <div className="travel-card-price">
            <strong>{formatDKK(proposal.totalBasisDKK)}</strong>
            <p>Samlet basispris</p>
            {!isDemo && (stale
              ? <p className="text-sm text-muted-foreground">Prisen kunne ikke bekræftes</p>
              : proposal.fetchedAt && (
                <p className="text-xs text-muted-foreground">Pris hentet {formatClockTimeDa(proposal.fetchedAt)}</p>
              ))}
          </div>
        </div>
        {budget !== undefined && (
          <p className="travel-balance"><strong>{formatDKK(Math.abs(budget - proposal.totalBasisDKK))}</strong> {budget >= proposal.totalBasisDKK ? "tilbage af basisbudgettet" : "over basisbudgettet"} · før tillæg</p>
        )}
        <details className="travel-details">
          <summary>Se rejsedetaljer</summary>
          <dl className="travel-itinerary">
            <div><dt>Fly ud</dt><dd>{proposal.flight.departAirportCode} · {formatDateShortDa(proposal.flight.departDate)} · {proposal.flight.airline}</dd></div>
            <div><dt>Fly hjem</dt><dd>{formatDateShortDa(proposal.flight.returnDepartDate)}</dd></div>
            <div><dt>Hotelophold</dt><dd>{formatDateShortDa(proposal.hotel.checkInDate)} – {formatDateShortDa(proposal.hotel.checkOutDate)}{proposal.hotel.areaLabel ? ` · ${proposal.hotel.areaLabel}` : ""}</dd></div>
          </dl>
          <p><strong>Hvorfor dette match?</strong> {proposal.explanation}</p>
          {proposal.matchReasons.length > 0 && (
            <ul role="list" className="mt-2 flex flex-wrap gap-1.5">
              {proposal.matchReasons.slice(0, 4).map((reason, index) => (
                <li key={index} className="text-xs rounded-full border border-border px-2 py-0.5 bg-background text-muted-foreground">
                  {reason}
                </li>
              ))}
            </ul>
          )}
          <p><strong>Basispris for hele gruppen</strong> {isDemo ? "(demo)" : `· ${proposal.flight.quote?.adults} voksne · ${proposal.hotel.quote?.rooms} værelser`}</p>
          {!isDemo && <p>Separate køb: fly fra {proposal.flight.quote?.provider} ({proposal.flight.quote?.seller}), hotel fra {proposal.hotel.quote?.provider} ({proposal.hotel.quote?.seller}). Tillæg kan ændre totalen.</p>}
          <dl className="travel-extras">
            <div><dt>Fly i alt</dt><dd>{formatDKK(proposal.flightBasisDKKTotal)}</dd></div>
            <div><dt>Hotel i alt</dt><dd>{formatDKK(proposal.hotelBasisDKKTotal)}</dd></div>
          </dl>
          <p><strong>Tillæg uden for basisprisen</strong></p>
                    <dl className="travel-extras">
                      {([
                        ["Bagage", proposal.bagageDKKTotal], ["Transfer", proposal.transferDKKTotal],
                        ["Måltider", proposal.mealsDKKTotal], ["Afgifter", proposal.localTaxesDKKTotal],
                      ] as const)
                        .map(([name, value]) => (
                          <div key={name}><dt>{name}</dt><dd>{value != null && Number.isFinite(value) && value >= 0 ? formatDKK(value) : "Ikke oplyst"}</dd></div>
                        ))}
                    </dl>
        </details>

        {!isDemo && (
          <div className="mt-4 flex gap-2 flex-wrap">
            {links.map(({ label, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg border border-primary/20 bg-primary/5 hover:bg-primary hover:text-primary-foreground text-sm transition-all"
              >
                {label}
              </a>
            ))}
            {links.length < 2 && (
              <p className="text-sm text-muted-foreground italic">
                {links.length === 0
                  ? "Bookinglinks er ikke tilgængelige."
                  : "Kun det viste bookinglink er tilgængeligt."}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
