import { useEffect, useRef, useState } from "react";
import { byCity, hotels, type Property } from "@/lib/hotelCatalog";
import type { Rate } from "@/lib/hotelRates";
import TripEstimate, { type PriceProps } from "./TripEstimate";

const areas = Array.from(new Set(hotels.map(h => h.city))).sort((a,b) => a.localeCompare(b, "da"));
const euros = (n: number) => `${n.toLocaleString("da-DK", { minimumFractionDigits: 2 })} EUR`;
type Row = { hotel: Property; rate: Rate | null; source?: string; fetchedAt?: string; failed?: boolean };

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const finish = () => { clearTimeout(timer); signal.removeEventListener("abort", finish); resolve(); };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  });
}

export default function HotelCatalog({ values, flight }: PriceProps) {
  const [city, setCity] = useState(byCity(values.destinationQuery)[0]?.city ?? "");
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const selected = city === "*" ? hotels : byCity(city);
  const priced = rows.filter((row): row is Row & { rate: Rate } => row.rate !== null)
    .sort((a,b) => a.rate.amountEUR - b.rate.amountEUR);
  const errors = rows.filter(row => row.failed).length;
  const { departureDate, returnDate, travelersAdults, rooms } = values;
  const valid = departureDate && returnDate > departureDate && travelersAdults >= rooms && travelersAdults <= 4 && rooms >= 1 && rooms <= 2;

  async function search() {
    if (active.current || !valid || !selected.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setRows([]); setMessage(""); setRunning(true);
    try {
      for (const hotel of selected) {
        if (signal.aborted) break;
        const request = () => fetch("/api/hotel-rates", {
          method: "POST", signal, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...values, destinationId: undefined, destinationQuery: hotel.city, hotelId: hotel.id }),
        });
        let res = await request();
        // 429 is local pacing only. A refusal at the hotel is returned as 503 and ends the run.
        if (res.status === 429) {
          await pause(2100, signal);
          if (signal.aborted) break;
          res = await request();
        }
        if (res.status === 503 || res.status === 429) {
          setMessage("Søgningen er sat på pause. Prøv igen om 15 minutter."); break;
        }
        if (res.status === 400) { setMessage("Tjek datoerne og dine søgevalg."); break; }
        if (!res.ok && res.status !== 502) throw new Error();
        const result = res.ok ? await res.json() : { rate: null, failed: true };
        if (signal.aborted) break;
        setRows(prev => [...prev, { ...result, hotel }]);
        if (hotel !== selected[selected.length - 1]) await pause(2100, signal);
      }
    } catch { if (!signal.aborted) setMessage("Forbindelsen blev afbrudt. Prøv igen senere."); }
    finally { active.current = null; setRunning(false); }
  }

  function stop() {
    if (!active.current) return;
    active.current.abort();
    setMessage("Stoppet. De hentede priser er bevaret.");
  }

  return <details className="mt-4 border-t pt-3 text-sm" onToggle={e => { if (!e.currentTarget.open) stop(); }}>
    <summary className="cursor-pointer font-semibold">Sammenlign hotelpriser · {hotels.length} overnatningssteder</summary>
    <p className="my-2">{departureDate} → {returnDate} · Voksne: {travelersAdults} · Værelser: {rooms}. Hotelpriser uden budgetfilter.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0">Hotelområde
        <select className="block w-full rounded-lg border p-2" disabled={running} value={city}
          onChange={e => { setCity(e.target.value); setRows([]); setMessage(""); }}>
          <option value="">Vælg område</option>
          <option value="*">Alle områder ({hotels.length})</option>
          {areas.map(area => <option key={area} value={area}>{area} ({byCity(area).length})</option>)}
        </select>
      </label>
      {running ? <button className="rounded-lg border p-2" type="button" onClick={stop}>Stop søgning</button> : <button className="rounded-lg bg-stone-800 p-2 text-white disabled:opacity-50" type="button"
        onClick={search} disabled={!valid || !selected.length}>Hent priser fra {selected.length} {selected.length === 1 ? "sted" : "steder"}</button>}
    </div>
    {!valid && <p>Vælg gyldige datoer, 1–4 voksne og 1–2 værelser med mindst én voksen pr. værelse.</p>}
    <p className="mt-2">Ét opslag ad gangen. Alle områder tager flere minutter. Priserne er vejledende. Kontrollér skat, måltider og afbestilling hos stedet.</p>
    {(running || rows.length > 0) && <>
      <progress className="mt-3 w-full" aria-label="Gennemgåede steder" value={rows.length} max={selected.length} />
      <p role="status">{rows.length} af {selected.length} gennemgået · {priced.length} med pris · {rows.length - priced.length - errors} uden sikkert match · {errors} fejl</p>
    </>}
    {message && <p role="status">{message}</p>}
    {rows.length > 0 && !running && <a className="inline-block py-2 underline" download="hotelpriser.json"
      href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify({ departureDate, returnDate, travelersAdults, rooms, rows }, null, 2))}`}>Gem resultater som JSON</a>}
    <ol>{priced.map(({ hotel, rate, source, fetchedAt }) => <li key={hotel.id} className="border-t py-3 break-words">
      <div className="flex flex-wrap justify-between gap-1 font-semibold"><span>{hotel.name} · {hotel.city}</span>
        <span>Fra {euros(rate.amountEUR)} / {rate.nights} {rate.nights === 1 ? "nat" : "nætter"}</span></div>
      <p>{rate.label} · {rate.taxEUR === null ? "Turistskat ikke oplyst" : `Oplyst turistskat: ${euros(rate.taxEUR)} (tjek om inkluderet)`}</p>
      <a className="underline" href={source} target="_blank" rel="noreferrer">Se søgning hos stedet</a>
      {fetchedAt && ` · Hentet ${new Date(fetchedAt).toLocaleString("da-DK")}`}
      <TripEstimate values={values} flight={flight} city={hotel.city} nights={rate.nights} amount={rate.amountEUR} />
    </li>)}</ol>
  </details>;
}