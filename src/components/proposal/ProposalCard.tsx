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
  const links = isDemo ? [] : [
    { label: "Se fly hos udbyderen", href: providerLink(proposal.flight.bookingUrl) },
    { label: "Se hotel hos udbyderen", href: providerLink(proposal.hotel.bookingUrl) },
  ].filter((link): link is { label: string; href: string } => link.href !== null);

  return (
    <div className="border border-border rounded-xl p-4 bg-card">
      {isDemo && <p className="mb-2 text-sm font-semibold">Demoeksempel – ikke bookbart</p>}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-base font-semibold">{proposal.destinationLabel}</div>
          <div className="text-sm text-muted-foreground mt-1">
            {proposal.hotel.name} • vurdering {proposal.hotel.rating.toFixed(1)}/10
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            {proposal.hotel.reviewCount} anmeldelser • pool: {proposal.hotel.pool ? "ja" : "nej"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold">{formatDKK(proposal.totalBasisDKK)}</div>
          <div className="text-xs text-muted-foreground">samlet basis (fly+hotel)</div>
          <div className="text-xs text-muted-foreground mt-1">{directText}</div>
        </div>
      </div>

      <div className="mt-4 text-sm text-muted-foreground">
        {proposal.explanation}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {proposal.matchReasons.slice(0, 4).map((r, idx) => (
          <div
            key={idx}
            className="text-xs rounded-full border border-border px-3 py-1 bg-background"
          >
            {r}
          </div>
        ))}
      </div>

      <div className="mt-4">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <div className="text-muted-foreground text-xs">Bagage</div>
            <div className="font-medium">
              {proposal.bagageDKKTotal == null
                ? "ukendt"
                : formatDKK(proposal.bagageDKKTotal)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">Transfer</div>
            <div className="font-medium">
              {proposal.transferDKKTotal == null
                ? "ukendt"
                : formatDKK(proposal.transferDKKTotal)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">Måltider</div>
            <div className="font-medium">
              {proposal.mealsDKKTotal == null
                ? "ukendt"
                : formatDKK(proposal.mealsDKKTotal)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">Lokale afgifter</div>
            <div className="font-medium">
              {proposal.localTaxesDKKTotal == null
                ? "ukendt"
                : formatDKK(proposal.localTaxesDKKTotal)}
            </div>
          </div>
        </div>
      </div>

      {!isDemo && (
        <div className="mt-4 flex gap-3 flex-wrap">
          {links.map(({ label, href }) => (
            <a key={label} href={href} target="_blank" rel="noreferrer"
              className="px-4 py-2 rounded-lg border border-border hover:bg-foreground hover:text-background text-sm bg-card">
              {label}
            </a>
          ))}
          {links.length < 2 && <p className="text-sm text-muted-foreground">
            {links.length === 0 ? "Bookinglinks er ikke tilgængelige." : "Kun det viste bookinglink er tilgængeligt."}
          </p>}
        </div>
      )}
    </div>
  );
}
