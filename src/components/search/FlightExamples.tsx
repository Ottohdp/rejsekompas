import type { Lookup } from "./LocalPrices";
import type { SearchFormValues } from "./defaults";
import type { Flight } from "./TripEstimate";

export type FlightResult = { exact: boolean; rows: Flight[]; source: string; fetchedAt: string };

export function exactFlight(values: SearchFormValues, airport?: string, data?: FlightResult) {
  if (!airport || airport === values.fromAirportCode || data?.exact !== true) return;
  const route = `https://deals.airhint.com/cheapest-deals/return/${values.fromAirportCode}/${airport}/${Number(values.departureDate.slice(5, 7))}`;
  if (data.source !== route) return;
  return data.rows.filter(row => row.depart === values.departureDate && row.back === values.returnDate &&
    Number.isSafeInteger(row.eur) && row.eur > 0).sort((a, b) => a.eur - b.eur)[0];
}

export default function FlightExamples({ result, busy, error, lookup }: Lookup<FlightResult>) {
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