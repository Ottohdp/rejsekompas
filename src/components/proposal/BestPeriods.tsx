"use client";

import { useEffect, useState } from "react";
import { formatDateShortDa } from "@/lib/format";
import type { BestPeriod } from "@/lib/bestPeriods";

type BestPeriodsProps = {
  destinationId?: string | null;
  departureDate: string;
  returnDate: string;
  flexDays: number;
};

/**
 * Viser de billigste perioder i et fleksibelt vindue (±flexDays dage),
 * beregnet deterministisk fra helligdage, skoleferier, ugedag, sæson og
 * eventuelle historiske priser. Henter via /api/best-periods.
 */
export default function BestPeriods({
  destinationId,
  departureDate,
  returnDate,
  flexDays,
}: BestPeriodsProps) {
  const [periods, setPeriods] = useState<BestPeriod[] | null>(null);
  const [hasHistoricalData, setHasHistoricalData] = useState(false);

  useEffect(() => {
    if (!destinationId || flexDays <= 0) {
      setPeriods(null);
      return;
    }
    setPeriods(null);
    setHasHistoricalData(false);
    let cancelled = false;
    fetch("/api/best-periods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destinationId, departureDate, returnDate, flexDays }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setPeriods(data.periods ?? []);
        setHasHistoricalData(!!data.hasHistoricalData);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [destinationId, departureDate, returnDate, flexDays]);

  if (!destinationId || flexDays <= 0) return null;
  if (!periods || periods.length === 0) return null;

  const cheapest = periods[0];

  return (
    <section className="best-periods travel-shell" aria-label="Mulige gode rejseperioder">
      <h2>💡 Mulige gode perioder (±{flexDays} dage)</h2>
      <p className="text-sm text-muted-foreground">
        {hasHistoricalData
          ? "Beregnet ud fra helligdage, skoleferier, ugedag, sæson og historiske priser for destinationen."
          : "Beregnet ud fra helligdage, skoleferier, ugedag og sæson. Vejledende vurdering, ikke aktuelle priser."}
      </p>

      <div className="best-periods-list">
        {periods.map((p, i) => {
          const label =
            p.weatherQuality >= 0.8 ? "godt vejr" : p.weatherQuality >= 0.5 ? "ok" : "regnsår";
          return (
            <div
              key={p.departureDate}
              className={`best-period-card ${i === 0 ? "best-period-top" : ""}`}
            >
              <div className="best-period-rank">
                {i === 0 ? "Bedste bud" : `Nr. ${i}`}
              </div>
              <div className="best-period-main">
                <strong>
                  {formatDateShortDa(p.departureDate)} – {formatDateShortDa(p.returnDate)}
                </strong>
                <span>
                  {p.nights} nætter · vejr: {label}
                  {p.inBadSeason ? " · regntid" : ""}
                </span>
              </div>
              <ul className="best-period-reasons">
                {p.reasons.slice(0, 3).map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {cheapest && cheapest.departureDate !== departureDate && (
        <p className="text-xs text-muted-foreground">
          Det bedste vejledende bud er {formatDateShortDa(cheapest.departureDate)} i stedet for{" "}
          {formatDateShortDa(departureDate)}.
        </p>
      )}
    </section>
  );
}
