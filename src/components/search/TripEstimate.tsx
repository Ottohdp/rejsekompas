import type { parseMonth } from "@/lib/airhint";
import type { SearchFormValues } from "./defaults";

export type Flight = ReturnType<typeof parseMonth>[number];
export type PriceProps = { values: SearchFormValues; flight?: Flight };

type Estimate = PriceProps & {
  city: string; nights: number | null; amount: number; dkkPerEuro?: number;
};

function totalPrice({ values, flight, city, nights, amount, dkkPerEuro }: Estimate) {
  if (!flight || city !== values.destinationQuery || !nights || nights < 1 ||
      nights !== (Date.parse(values.returnDate) - Date.parse(values.departureDate)) / 86400000 ||
      !Number.isFinite(amount) || amount <= 0) return null;
  const factor = dkkPerEuro ?? 1;
  const total = flight.eur * values.travelersAdults * factor + amount;
  if (factor <= 0 || !Number.isFinite(total)) return null;
  return total;
}

const format = (total: number) => total.toLocaleString("da-DK", { maximumFractionDigits: 2 });

export function BestEstimate({ values, flight, sunset, stay, dkkPerEuro }: PriceProps & {
  sunset?: { hotel: string; totalDkk: number; nights: number | null };
  stay?: { amountEUR: number; nights: number } | null;
  dkkPerEuro: number;
}) {
  const common = { values, flight, city: values.destinationQuery };
  const dkk = sunset && totalPrice({ ...common, nights: sunset.nights, amount: sunset.totalDkk, dkkPerEuro });
  const eur = stay && totalPrice({ ...common, city: "Lissabon", nights: stay.nights, amount: stay.amountEUR });
  const converted = eur && dkk ? eur * dkkPerEuro : null;
  let best: string;
  if (dkk && (!converted || dkk <= converted)) best = `${sunset?.hotel} · ${format(dkk)} DKK`;
  else if (converted) best = `INT Lisboa Suites · ${format(converted)} DKK`;
  else if (eur) best = `INT Lisboa Suites · ${format(eur)} EUR`;
  else return null;
  return <p className="mt-3 text-sm" aria-live="polite">
    <strong>Billigste overslag: {best}</strong> · fly og hotel for {values.travelersAdults} {values.travelersAdults === 1 ? "voksen" : "voksne"}.
    {converted && ` Sammenlignet ved din kurs ${dkkPerEuro.toString().replace(".", ",")} DKK pr. EUR.`}
    {sunset && !dkk && " Sunset indgår først, når du angiver en gyldig kurs."}
  </p>;
}

export default function TripEstimate(props: Estimate) {
  const { values, flight, amount, dkkPerEuro } = props;
  const total = totalPrice(props);
  if (!flight || !total) return null;
  const currency = dkkPerEuro === undefined ? "EUR" : "DKK";
  return <div className="mt-2 border-l-2 border-current pl-3">
    <strong>Fly + hotel: {format(total)} {currency}</strong>
    <p>AirHint · {flight.airline} tur/retur: {values.travelersAdults} × {flight.eur} EUR
      {currency === "DKK" && ` × kurs ${dkkPerEuro?.toString().replace(".", ",")}`} + {currency === "DKK" ? "Sunset" : "Octorate"}: {amount.toLocaleString("da-DK")} {currency} for hele opholdet.</p>
    <p>Vejledende, kan ikke bookes samlet. Samme flypris antaget pr. voksen. Bagage og afgifter kan komme oveni.</p>
  </div>;
}