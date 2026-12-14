import { useState } from "react";
import type { SearchFormValues } from "./defaults";
import type { Flight } from "./TripEstimate";

type Result = { exact: boolean; rows: Flight[]; source: string; fetchedAt: string };

export default function FlightExamples({ values, onFlight }: { values: SearchFormValues; onFlight: (flight?: Flight) => void }) {
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function lookup() {
    onFlight(undefined);
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch("/api/flight-examples", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      if (response.status === 400) return setError("Tjek by, datoer og afgang fra CPH, BLL eller AAL.");
      if (!response.ok) throw new Error();
      const data: Result = await response.json();
      const route = `https://deals.airhint.com/cheapest-deals/return/${values.fromAirportCode}/LIS/${Number(values.departureDate.slice(5, 7))}`;
      if (values.destinationQuery === "Lissabon" && data.exact && data.source === route) {
        onFlight(data.rows.filter(row => row.depart === values.departureDate && row.back === values.returnDate &&
          Number.isSafeInteger(row.eur) && row.eur > 0).sort((a, b) => a.eur - b.eur)[0]);
      }
      setResult(data);
    } catch { setError("AirHint kunne ikke læses. Prøv igen senere."); }
    finally { setBusy(false); }
  }
  return <aside className="mt-4 border-t pt-3 text-sm" aria-label="Vejledende flypriser">
    <button className="font-semibold underline underline-offset-4" type="button" disabled={busy} onClick={lookup}>
      {busy ? "Henter …" : "Hent flypriser fra AirHint"}
    </button>
    <p className="mt-2">Kun tur/retur. Priserne er ikke bekræftet for dit selskab. Øvrige filtre indgår ikke.</p>
    <div aria-live="polite">
      {error && <p>{error}</p>}
      {result && <>
        <p className="mt-3 font-semibold">{!result.rows.length ? "Ingen priser i den valgte måned." : result.exact
          ? "Priseksempler på dine datoer" : "Intet præcist match. Her er andre datoer:"}</p>
        <ul>{result.rows.map(({ depart, back, airline, eur }, index) =>
          <li className="flex flex-wrap justify-between gap-2 border-b py-2" key={index}>
            <span>{depart} → {back} · {airline}</span><strong>{eur} EUR</strong>
          </li>)}</ul>
        <p className="mt-2"><a className="underline" href={result.source} target="_blank" rel="noreferrer">AirHint · månedstabel</a>
          {` · Hentet ${new Date(result.fetchedAt).toLocaleString("da-DK")} · ikke en bookingpris`}</p>
      </>}
    </div>
  </aside>;
}