"use client";

import { useEffect, useState } from "react";

type Trend = {
  firstPrice: number | null;
  lastPrice: number | null;
  change: number | null;
  entries: Array<{
    totalBasisDKK: number;
    fetchedAt: number;
  }>;
};

/**
 * Viser en prishistorik-badge pr. destination:
 *  - "Pris uændret" hvis kun én observation
 *  - "Pris faldet X kr." eller "Pris steget X kr." hvis to eller flere
 *  - "Ingen historik endnu" hvis ingen data
 *
 * Data hentes fra /api/search-history?destinationId=...
 */
export function PriceHistoryBadge({
  destinationId,
}: {
  destinationId: string;
}) {
  const [trend, setTrend] = useState<Trend | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/search-history?destinationId=${encodeURIComponent(destinationId)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.trend) {
          setTrend(data.trend);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [destinationId]);

  if (loading) return null;
  if (!trend || trend.entries.length === 0) return null;

  const change = trend.change;
  if (change === null || trend.entries.length < 2) {
    return (
      <span
        className="text-xs text-muted-foreground"
        aria-label="Prishistorik: ingen ændring endnu"
      >
        {trend.entries.length === 1 ? "Første observation" : "Pris uændret"}
      </span>
    );
  }

  const pct =
    trend.firstPrice && trend.lastPrice
      ? Math.round((change / trend.firstPrice) * 100)
      : null;
  const isDown = change < 0;
  const isUp = change > 0;

  return (
    <span
      className={`text-xs font-medium ${
        isDown ? "text-green-700" : isUp ? "text-red-700" : "text-muted-foreground"
      }`}
      aria-label={`Prisændring: ${isDown ? "faldet" : isUp ? "steget" : "uændret"} ${Math.abs(
        change
      )} kr.`}
    >
      {isDown ? "↓" : isUp ? "↑" : "→"} {Math.abs(change).toLocaleString("da-DK")} kr.
      {pct !== null && Math.abs(pct) >= 1 && ` (${isDown ? "" : "+"}${pct} %)`}
    </span>
  );
}
