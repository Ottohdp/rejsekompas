"use client";

import { useEffect, useState } from "react";

type BestDateResult = {
  depart: string;
  return: string;
  priceWeight: number;
  label: string;
  reasons: string[];
};

/**
 * Viser anbefalede billigste datoer i et fleksibelt vindue.
 * Hentet fra /api/best-dates. Null hvis ikke flex-mode eller intet destination.
 */
export function BestDatesBanner({
  departureDate,
  returnDate,
  flexDays,
  destinationId,
}: {
  departureDate: string;
  returnDate: string;
  flexDays: number;
  destinationId?: string;
}) {
  const [results, setResults] = useState<BestDateResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!departureDate || !returnDate || flexDays <= 0) {
      setResults(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch("/api/best-dates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        departureDate,
        returnDate,
        flexDays,
        destinationId,
      }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Fejl");
        return res.json();
      })
      .then((data) => {
        if (data.results) setResults(data.results);
        else setResults(null);
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError("Kunne ikke finde billigste datoer");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [departureDate, returnDate, flexDays, destinationId]);

  if (loading) {
    return (
      <p className="text-xs text-muted-foreground mt-2">
        Finder billigste datoer...
      </p>
    );
  }

  if (error) {
    return (
      <p className="text-xs text-red-700 mt-2">{error}</p>
    );
  }

  if (!results || results.length === 0) return null;

  const cheapest = results[0];

  return (
    <div className="mt-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
      <p className="text-sm font-medium text-emerald-900">
        Anbefalede billigste datoer
      </p>
      <p className="text-xs text-emerald-800 mt-1">
        Billigste: {cheapest.depart} → {cheapest.return} (niveau:{" "}
        {Math.round(cheapest.priceWeight * 100)}%)
      </p>
      <ul className="text-xs text-emerald-800 mt-1 space-y-0.5">
        {results.slice(0, 3).map((r, i) => (
          <li key={`${r.depart}-${r.return}`}>
            {i === 0 ? "→" : i === 1 ? "→" : "→"}{" "}
            {r.label} ({Math.round(r.priceWeight * 100)}%)
            {r.reasons.length > 0 && (
              <span className="text-emerald-700"> — {r.reasons.join(", ")}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
