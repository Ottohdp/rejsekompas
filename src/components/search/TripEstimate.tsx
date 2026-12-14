import type { parseMonth } from "@/lib/airhint";
import type { SearchFormValues } from "./defaults";

export type Flight = ReturnType<typeof parseMonth>[number];
export type PriceProps = { values: SearchFormValues; flight?: Flight };

export default function TripEstimate({ values, flight, city, nights, amount, dkkPerEuro }: PriceProps & {
  city: string; nights: number | null; amount: number; dkkPerEuro?: number;
}) {
  if (!flight || city !== values.destinationQuery || !nights || nights < 1 ||
      nights !== (Date.parse(values.returnDate) - Date.parse(values.departureDate)) / 86400000 ||
      !Number.isFinite(amount) || amount <= 0) return null;
  const currency = dkkPerEuro === undefined ? "EUR" : "DKK";
  const factor = dkkPerEuro ?? 1;
  const total = flight.eur * values.travelersAdults * factor + amount;
  if (factor <= 0 || !Number.isFinite(total)) return null;
  return <div className="mt-2 border-l-2 border-current pl-3">
    <strong>Fly + hotel: {total.toLocaleString("da-DK", { maximumFractionDigits: 2 })} {currency}</strong>
    <p>AirHint · {flight.airline} tur/retur: {values.travelersAdults} × {flight.eur} EUR
      {currency === "DKK" && ` × kurs ${factor.toString().replace(".", ",")}`} + {currency === "DKK" ? "Sunset" : "Octorate"}: {amount.toLocaleString("da-DK")} {currency} for hele opholdet.</p>
    <p>Vejledende, kan ikke bookes samlet. Samme flypris antaget pr. voksen. Bagage og afgifter kan komme oveni.</p>
  </div>;
}