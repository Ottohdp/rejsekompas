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

export function ProposalCard({ proposal }: { proposal: TripProposal }) {
  const directText = proposal.flight.direct ? "Direkte fly" : "Ikke direkte";
  const isDemo = proposal.isDemo !== false;
  const links = isDemo
    ? []
    : [
        { label: "Se fly hos udbyderen", href: providerLink(proposal.flight.bookingUrl) },
        { label: "Se hotel hos udbyderen", href: providerLink(proposal.hotel.bookingUrl) },
      ].filter((link): link is { label: string; href: string } => link.href !== null);

  return (
    <div
      className={`border border-border rounded-xl p-4 bg-card transition-all ${
        isDemo ? "bg-muted/30" : "hover:shadow-md hover:border-primary/30"
      }`}
    >
      {isDemo && (
        <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
          <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground">Demoeksempel</span>
          <span>– ikke bookbart</span>
        </div>
      )}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-lg font-bold">{proposal.destinationLabel}</div>
          <div className="text-sm text-muted-foreground mt-0.5">
            {proposal.hotel.name} • vurdering {proposal.hotel.rating.toFixed(1)}/10
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            {proposal.hotel.reviewCount} anmeldelser • pool: {proposal.hotel.pool ? "ja" : "nej"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold">{formatDKK(proposal.totalBasisDKK)}</div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            samlet basis (fly+hotel)
          </div>
          <div className="text-xs text-muted-foreground mt-1">{directText}</div>
        </div>
      </div>

      <div className="mt-4 p-3 bg-accent/50 rounded-lg border border-accent/20">
        <div className="text-xs font-semibold mb-1 text-accent-foreground">Hvorfor dette match?</div>
        <div className="text-sm text-foreground leading-relaxed">{proposal.explanation}</div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {proposal.matchReasons.slice(0, 4).map((r, idx) => (
          <div
            key={idx}
            className="text-[10px] rounded-full border border-border px-2 py-0.5 bg-background text-muted-foreground"
          >
            {r}
          </div>
        ))}
      </div>

      <div className="mt-4 pt-3 border-t border-border flex flex-wrap gap-x-6 gap-y-1">
        <div className="flex gap-2 items-center">
          <span className="text-[10px] text-muted-foreground uppercase">Bagage:</span>
          <span className="text-xs font-medium">
            {proposal.bagageDKKTotal == null ? "ukendt" : formatDKK(proposal.bagageDKKTotal)}
          </span>
        </div>
        <div className="flex gap-2 items-center">
          <span className="text-[10px] text-muted-foreground uppercase">Transfer:</span>
          <span className="text-xs font-medium">
            {proposal.transferDKKTotal == null ? "ukendt" : formatDKK(proposal.transferDKKTotal)}
          </span>
        </div>
        <div className="flex gap-2 items-center">
          <span className="text-[10px] text-muted-foreground uppercase">Måltider:</span>
          <span className="text-xs font-medium">
            {proposal.mealsDKKTotal == null ? "ukendt" : formatDKK(proposal.mealsDKKTotal)}
          </span>
        </div>
        <div className="flex gap-2 items-center">
          <span className="text-[10px] text-muted-foreground uppercase">Afgifter:</span>
          <span className="text-xs font-medium">
            {proposal.localTaxesDKKTotal == null ? "ukendt" : formatDKK(proposal.localTaxesDKKTotal)}
          </span>
        </div>
      </div>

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
  );
}
