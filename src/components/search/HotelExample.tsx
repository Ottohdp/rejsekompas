import { useState } from "react";
import TripEstimate, { type PriceProps } from "./TripEstimate";
import type { parseStay } from "@/lib/lisbonHotel";

type Result = { stay: ReturnType<typeof parseStay>; fetchedAt: string; source: string };
const euros = (amount: number) => `${amount.toLocaleString("da-DK")} EUR`;

export default function HotelExample({ values, flight }: PriceProps) {
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { travelersAdults, rooms, departureDate, returnDate } = values;
  if (travelersAdults < 1 || travelersAdults > 4 || rooms !== Math.ceil(travelersAdults / 2)) {
    return <p className="mt-3 text-sm">INT Lisboa Suites: Vælg ét værelse til 1–2 voksne eller to til 3–4 voksne.</p>;
  }
  async function lookup() {
    setBusy(true);
    setResult(undefined);
    setError("");
    try {
      const response = await fetch("/api/hotel-example", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      if (response.status === 400) return setError("Tjek datoerne og dine søgevalg.");
      if (!response.ok) throw new Error();
      setResult(await response.json());
    } catch { setError("Hotellets side kunne ikke læses. Prøv igen senere."); }
    finally { setBusy(false); }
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