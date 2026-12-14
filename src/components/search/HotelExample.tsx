import type { Lookup } from "./LocalPrices";
import TripEstimate, { type PriceProps } from "./TripEstimate";
import type { parseStay } from "@/lib/lisbonHotel";

export type HotelResult = { stay: ReturnType<typeof parseStay>; fetchedAt: string; source: string };
const euros = (amount: number) => `${amount.toLocaleString("da-DK")} EUR`;

export function intSource({ departureDate, returnDate, travelersAdults }: PriceProps["values"]) {
  const params = new URLSearchParams({ lang: "en", codice: "787593", checkin: departureDate,
    checkout: returnDate, pax: String(travelersAdults), children: "0" });
  return `https://book.octorate.com/octobook/site/reservation/result.xhtml?${params}`;
}

export default function HotelExample({ values, flight, valid, result, busy, error, lookup }:
  PriceProps & Lookup<HotelResult> & { valid: boolean }) {
  const { travelersAdults, rooms, departureDate, returnDate } = values;
  if (!valid) {
    return <p className="mt-3 text-sm">INT Lisboa Suites: Vælg gyldige datoer og ét værelse til 1–2 voksne eller to til 3–4 voksne.</p>;
  }
  const stay = result?.stay;
  return <aside aria-label="Hotelpris i Lissabon" className="mt-4 border-t pt-3 text-sm">
    <button className="font-semibold underline underline-offset-4" type="button" disabled={busy} onClick={lookup}>
      {busy ? "Henter hotelpris …" : "Hent hotelpris fra INT Lisboa Suites"}
    </button>
    <p className="mt-2">{travelersAdults} {travelersAdults === 1 ? "voksen" : "voksne"} · {rooms} {rooms === 1 ? "værelse" : "værelser"} · {departureDate} → {returnDate}</p>
    <div aria-live="polite">
      {error && <p>{error}</p>}
      {result && <>
        {stay ? <>
          <p className="mt-3"><strong className="text-lg">{euros(stay.amountEUR)}</strong> for hele opholdet ({stay.nights} {stay.nights === 1 ? "nat" : "nætter"})</p>
          <p>Dobbeltværelse med eget bad · uden måltider · ikke refunderbart.</p>
          <p>Hotellet oplyser turistskat på {euros(stay.taxEUR)}. Tjek hos hotellet, om den er inkluderet.</p>
          <p>Vejledende hotelpris uden fly. Ikke en bekræftet slutpris.</p>
          <TripEstimate values={values} flight={flight} city="Lissabon" nights={stay.nights} amount={stay.amountEUR} />
        </> : <p>Kunne ikke bekræfte en pris for dit valg. Det betyder ikke nødvendigvis, at hotellet er udsolgt.</p>}
        <p className="mt-2"><a className="underline" href={result.source} target="_blank" rel="noreferrer">Se søgningen hos INT Lisboa Suites</a>
          {` · Hentet ${new Date(result.fetchedAt).toLocaleString("da-DK")}`}</p>
      </>}
    </div>
  </aside>;
}