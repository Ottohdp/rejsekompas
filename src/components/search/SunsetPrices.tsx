import { useEffect, useRef, useState } from "react";
import type { SunsetOffer } from "@/lib/sunsetHotels";
import TripEstimate, { type PriceProps } from "./TripEstimate";

// Keep the server HTML parser out of the client bundle. Tested against SUNSET_CITIES.
const cities = [
  ["brussels", "Bruxelles"], ["budapest", "Budapest"], ["bucharest", "Bukarest"],
  ["edinburgh", "Edinburgh"], ["hamburg", "Hamborg"], ["copenhagen", "København"],
  ["lisbon", "Lissabon"], ["ljubljana", "Ljubljana"], ["verona", "Verona"],
];
export function hotelCity(query: string) {
  const name = query.trim().toLowerCase();
  return cities.find(([key, da]) => key === name || da.toLowerCase() === name || (name === "lisboa" && key === "lisbon"));
}

export function HotelCitySelect({ query, onSelect }: { query: string; onSelect: (name: string) => void }) {
  return <section className="mt-4 border-t pt-3 text-sm">
    <h2 className="font-semibold">Hotelpriser i 9 byer · Sunset</h2>
    <label className="my-2 flex flex-wrap items-center gap-2">Hotelby
      <select className="min-h-11 border bg-background px-3" value={hotelCity(query)?.[0] ?? ""}
        onChange={e => onSelect(e.target.selectedOptions[0].text)}>
        <option value="" disabled>Vælg by</option>
        {cities.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    <p>Valget ændrer destinationen ovenfor. I Lissabon kan du også sammenligne med fly.</p>
  </section>;
}

type Result = { source: string; fetchedAt: string; offers: SunsetOffer[] };
export default function SunsetPrices({ values, flight }: PriceProps) {
  const [result, setResult] = useState<Result>();
  const [rate, setRate] = useState("");
  const dkkPerEuro = /^\d+(?:[.,]\d+)?$/.test(rate.trim()) ? Number(rate.replace(",", ".")) : 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const { departureDate, returnDate, travelersAdults, rooms } = values;
  const nights = (Date.parse(returnDate) - Date.parse(departureDate)) / 86400000;
  const valid = nights >= 1 && nights <= 30 && Number.isInteger(travelersAdults) && travelersAdults >= 1 && travelersAdults <= 6 && rooms === 1;
  const city = hotelCity(values.destinationQuery);
  if (!city) return null;
  const [cityKey, name] = city;
  async function lookup() {
    const controller = new AbortController();
    active.current = controller;
    setBusy(true); setError(""); setResult(undefined);
    try {
      const res = await fetch("/api/sunset-prices", {
        method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, destinationQuery: name, cityKey }),
      });
      if (res.status === 429) return setError("Sunset er optaget. Vent lidt og prøv igen.");
      if (res.status === 400) return setError("Tjek datoerne og dine søgevalg.");
      if (!res.ok) throw new Error();
      const data: Result = await res.json();
      const offers = data.offers.filter(o => (o.nights === nights || o.nights === null) && Number.isFinite(o.totalDkk) && o.totalDkk > 0)
        .sort((a, b) => a.totalDkk - b.totalDkk);
      setResult({ ...data, offers });
    } catch { setError("Sunset kunne ikke læses. Prøv igen senere."); }
    finally { setBusy(false); }
  }
  return <aside aria-label="Sunset" className="mt-3 text-sm">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="bg-stone-800 px-3 text-white disabled:opacity-50" disabled={!valid || busy} onClick={lookup}>
        {busy ? "Henter fra Sunset …" : "Hent priser fra Sunset"}
      </button>
      <p>{valid ? `${name} · ${departureDate} → ${returnDate} · Voksne: ${travelersAdults} · 1 værelse`
        : "Vælg 1–30 nætter, 1–6 voksne og ét værelse."}</p>
    </div>
    <div aria-live="polite">
      {error && <p>{error}</p>}
      {result && <>
        <p className="my-2"><a className="underline" href={result.source} target="_blank" rel="noreferrer">Sunset · {name}</a>
          {` · Hentet ${new Date(result.fetchedAt).toLocaleString("da-DK")}`}</p>
        {!result.offers.length ? <p>Ingen læsbare priser for opholdet. Prøv igen senere.</p> : <>
          <p>Vejledende fra-priser for hele opholdet, ikke bookingpriser. Tjek værelse og afgifter hos hotellet.</p>
          {flight && result.offers.some(o => o.nights === nights) && <>
            <label className="my-2 flex flex-wrap items-center gap-2">Din kurs (DKK pr. EUR)
              <input inputMode="decimal" className="w-28 border bg-background px-2" value={rate} maxLength={12}
                onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
                onChange={e => setRate(e.target.value)} />
            </label>
            {!dkkPerEuro && <p>Indtast en positiv kurs for at se fly og hotel samlet i kroner.</p>}
          </>}
          <ol>{result.offers.map((offer, i) => <li className="border-b py-3 break-words" key={i}>
            <div className="flex flex-wrap justify-between gap-2 font-semibold"><span>{offer.hotel}</span>
              <span>{offer.totalDkk.toLocaleString("da-DK")} DKK</span></div>
            {offer.room && <p>{offer.room}</p>}
            {offer.nights === null && <p>Antal nætter ikke bekræftet · kun hotelpris</p>}
            <TripEstimate values={values} flight={flight} city={name} nights={offer.nights} amount={offer.totalDkk} dkkPerEuro={dkkPerEuro} />
          </li>)}</ol>
        </>}
      </>}
    </div>
  </aside>;
}