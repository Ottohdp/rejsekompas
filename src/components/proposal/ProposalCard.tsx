import { TripProposal } from "@/lib/types";
import { formatDateShortDa, formatDKK } from "@/lib/format";

export function ScoreBadge({
  title,
  proposal,
  kind,
}: {
  title: string;
  proposal: TripProposal;
  kind: "topMatch" | "bestHotel" | "cheapest";
}) {
  const scoreText =
    kind === "topMatch"
      ? "Bedste samlede match"
      : kind === "bestHotel"
        ? "Bedst anmeldt hotel"
        : "Billigste match";

  return (
    <div className="text-xs uppercase tracking-wide text-muted-foreground">
      {title}: <span className="text-foreground">{scoreText}</span>
      <div className="mt-1 font-medium">{formatDKK(proposal.totalBasisDKK)} basis</div>
      <div className="text-[11px] mt-1">
        Fly: {proposal.flight.airline} • {proposal.flight.direct ? "direkte" : "1+ stop"}
      </div>
      <div className="text-[11px] mt-1">
        {formatDateShortDa(proposal.flight.arriveDate)} →{" "}
        {formatDateShortDa(proposal.flight.returnArriveDate)} • {proposal.nights} nætter
      </div>
    </div>
  );
}

function providerLink(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && url.hostname !== "example.com") return url.href;
  } catch {
    // Missing or malformed provider URL.
  }
  return null;
}

export function ProposalCard({ proposal, label, showPostcard = false, budget }: {
  proposal: TripProposal;
  label?: string;
  showPostcard?: boolean;
  budget?: number;
}) {
  const directText = proposal.flight.direct ? "Direkte fly" : "Ikke direkte";
  const isDemo = proposal.isDemo !== false;
  const links = isDemo
    ? []
    : [
        { label: "Se fly hos udbyderen", href: providerLink(proposal.flight.bookingUrl) },
        { label: "Se hotel hos udbyderen", href: providerLink(proposal.hotel.bookingUrl) },
      ].filter((link): link is { label: string; href: string } => link.href !== null);

  return (
    <article className="travel-card">
      {showPostcard && (
        <div className="travel-postcard">
          <span>REJSEKOMPAS / POSTKORT</span>
          <p>{proposal.destinationLabel}</p>
          <small>Illustration · ikke et hotelbillede</small>
        </div>
      )}
      <div className="travel-card-body">
        <div className="travel-card-flags">
          {label && <span>{label}</span>}
          {isDemo && <small>Demoeksempel <span>– ikke bookbart</span></small>}
        </div>
        <div className="travel-card-overview">
          <div className="travel-card-title">
            {!showPostcard && <p>{proposal.destinationLabel}</p>}
            <h3>{proposal.hotel.name}</h3>
            <div className="travel-card-meta">
              <strong>{proposal.hotel.rating.toFixed(1)}/10</strong> · {proposal.hotel.reviewCount} anmeldelser
            </div>
          </div>
          <div className="travel-card-dates">
            <strong>{proposal.nights} nætter</strong>
            <p>{formatDateShortDa(proposal.flight.departDate)} – {formatDateShortDa(proposal.flight.returnDepartDate)}</p>
            <p>{directText} · Pool: {proposal.hotel.pool ? "ja" : "nej"}</p>
          </div>
          <div className="travel-card-price">
            <strong>{formatDKK(proposal.totalBasisDKK)}</strong>
            <p>Samlet basispris</p>
          </div>
        </div>
        {typeof budget === "number" && budget > 0 && (
          <div className="travel-budget-meter">
            <meter aria-label={`Basispris i forhold til budget for ${proposal.hotel.name}`} min={0} max={budget} value={proposal.totalBasisDKK} />
            <small>{formatDKK(budget - proposal.totalBasisDKK)} tilbage af basisbudgettet</small>
          </div>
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
          <dl className="travel-extras">
            {([
              ["Bagage", proposal.bagageDKKTotal], ["Transfer", proposal.transferDKKTotal],
              ["Måltider", proposal.mealsDKKTotal], ["Afgifter", proposal.localTaxesDKKTotal],
            ] as const).map(([name, value]) => (
              <div key={name}><dt>{name}</dt><dd>{value == null ? "Ukendt" : formatDKK(value)}</dd></div>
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
