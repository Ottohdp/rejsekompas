import type { Lookup } from "./LocalPrices";
import type { SunsetOffer } from "@/lib/sunsetHotels";
import TripEstimate, { type PriceProps } from "./TripEstimate";

// Keep the server HTML parser out of the client bundle. Mirrors SUNSET_CITIES;
// the unit test in sunsetHotels.test.ts asserts the two stay in lockstep.
const cities: Array<[key: string, nameDa: string]> = [
  ["brussels", "Bruxelles"], ["budapest", "Budapest"], ["bucharest", "Bukarest"],
  ["edinburgh", "Edinburgh"], ["hamburg", "Hamborg"], ["copenhagen", "København"],
  ["lisbon", "Lissabon"], ["ljubljana", "Ljubljana"], ["verona", "Verona"],
  ["kefalonia", "Kefalonia"], ["porec", "Porec"], ["elgouna", "El Gouna"], ["phuket", "Phuket"],
];
const baseUrlByKey: Record<string, string> = {
  brussels: "https://www.brussels-hotel.org", budapest: "https://www.budapest-hotel.net",
  bucharest: "https://www.bucharest-hotel.org", edinburgh: "https://www.edinburgh-hotel.org",
  hamburg: "https://www.hamburg-hotel.org", copenhagen: "https://www.copenhagen-hotel.org",
  lisbon: "https://www.lisbon-hotel.org", ljubljana: "https://www.ljubljana-hotel.com",
  verona: "https://www.verona-hotel.org", kefalonia: "https://www.kefalonia-hotel.net",
  porec: "https://www.porec-hotel.com", elgouna: "https://www.el-gouna-hotel.com",
  phuket: "https://www.phuket-hotel.org",
};
export function sunsetSource(key?: string) {
  // An empty string (not a URL) when no key is passed so a live result can
  // never false-match a missing city.
  return key ? (baseUrlByKey[key] ?? `https://www.${key}-hotel.org`) : "";
}

export function hotelCity(query: string) {
  const name = query.trim().toLowerCase();
  return cities.find(([key, da]) => key === name || da.toLowerCase() === name || (name === "lisboa" && key === "lisbon"));
}

export function HotelCitySelect({ query, onSelect }: { query: string; onSelect: (name: string) => void }) {
  return <section className="mt-4 border-t pt-3 text-sm">
    <h2 className="font-semibold">Hotelpriser i 13 byer · Sunset</h2>
    <label className="my-2 flex flex-wrap items-center gap-2">Hotelby
      <select className="min-h-11 border bg-background px-3" value={hotelCity(query)?.[0] ?? ""}
        onChange={e => onSelect(e.target.selectedOptions[0].text)}>
        <option value="" disabled>Vælg by</option>
        {cities.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    <p>Valget ændrer destinationen ovenfor. Du kan også hente flypriser, hvis du rejser fra en anden lufthavn.</p>
  </section>;
}

export type SunsetResult = { source: string; fetchedAt: string; offers: SunsetOffer[] };
export function validOffers(result: SunsetResult | undefined, nights: number) {
  return result?.offers.filter(o => (o.nights === nights || o.nights === null) && Number.isFinite(o.totalDkk) && o.totalDkk > 0)
    .sort((a, b) => a.totalDkk - b.totalDkk) ?? [];
}

export default function SunsetPrices({ values, flight, name, valid, result, busy, error, lookup, rate, setRate, dkkPerEuro }:
  PriceProps & Lookup<SunsetResult> & {
    name: string; valid: boolean; rate: string; setRate: (rate: string) => void; dkkPerEuro: number;
  }) {
  const { departureDate, returnDate, travelersAdults } = values;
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
          {flight && result.offers.some(o => o.nights !== null) && <>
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