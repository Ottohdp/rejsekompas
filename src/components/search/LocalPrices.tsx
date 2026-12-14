import { useEffect, useRef, useState } from "react";
import { hotelAirport } from "@/lib/hotelFlights";
import FlightExamples, { exactFlight, type FlightResult } from "./FlightExamples";
import HotelCatalog from "./HotelCatalog";
import HotelExample, { intSource, type HotelResult } from "./HotelExample";
import SunsetPrices, { hotelCity, sunsetSource, validOffers, type SunsetResult } from "./SunsetPrices";
import { BestEstimate } from "./TripEstimate";
import type { SearchFormValues } from "./defaults";

export type Lookup<T> = { result?: T; busy: boolean; error?: string; lookup: () => void };

function useLookup<T>(url: string, body: SearchFormValues, failure: string, accepts: (data: T) => boolean): Lookup<T> {
  const [state, setState] = useState<Omit<Lookup<T>, "lookup">>({ busy: false });
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function lookup() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setState({ busy: true });
    try {
      const response = await fetch(url, {
        method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 400) return setState({ busy: false, error: url === "/api/flight-examples"
        ? "Tjek by, datoer og afgang fra CPH, BLL eller AAL." : "Tjek datoerne og dine søgevalg." });
      if (response.status === 429 && url === "/api/sunset-prices") {
        return setState({ busy: false, error: "Sunset er optaget. Vent lidt og prøv igen." });
      }
      if (!response.ok) throw new Error();
      const result: T = await response.json();
      if (!accepts(result)) throw new Error();
      setState({ busy: false, result });
    } catch { setState({ busy: false, error: failure }); }
    finally { active.current = null; }
  }
  return { ...state, lookup };
}

// SearchForm remounts this whole group on any input change, including rooms and adults.
export default function LocalPrices({ values }: { values: SearchFormValues }) {
  const city = hotelCity(values.destinationQuery);
  const airport = hotelAirport(values.destinationQuery);
  const trip = city ? { ...values, destinationQuery: city[1] } : values;
  const { travelersAdults: adults, rooms, fromAirportCode, departureDate, returnDate } = trip;
  const nights = (Date.parse(returnDate) - Date.parse(departureDate)) / 86400000;
  const valid = Number.isInteger(nights) && nights > 0 && Number.isInteger(adults) && adults >= 1;
  const sunsetValid = valid && nights <= 30 && adults <= 6 && rooms === 1;
  const lisbon = city?.[0] === "lisbon";
  const intValid = lisbon && valid && adults <= 4 && rooms === Math.ceil(adults / 2);
  const showFlight = city ? airport && airport !== fromAirportCode : values.destinationQuery.trim();
  const flights = useLookup<FlightResult>("/api/flight-examples", trip,
    "AirHint kunne ikke læses. Prøv igen senere.", data => Array.isArray(data.rows) && data.rows.every(row =>
      typeof row?.depart === "string" && typeof row.back === "string" && typeof row.airline === "string" && Number.isFinite(row.eur)));
  const sunsetBody = { ...trip, cityKey: city?.[0] };
  const sunset = useLookup<SunsetResult>("/api/sunset-prices", sunsetBody,
    "Sunset kunne ikke læses. Prøv igen senere.", data => data.source === sunsetSource(city?.[0]) &&
      Array.isArray(data.offers) && data.offers.every(o => typeof o?.hotel === "string" && (!o.room || typeof o.room === "string")));
  const hotel = useLookup<HotelResult>("/api/hotel-example", trip,
    "Hotellets side kunne ikke læses. Prøv igen senere.", data => data.source === intSource(trip) &&
      (data.stay === null || (Number.isFinite(data.stay.amountEUR) && Number.isFinite(data.stay.taxEUR) && data.stay.nights === nights)));
  const flight = exactFlight(trip, airport, flights.result);
  const [rate, setRate] = useState("");
  const dkkPerEuro = /^\d+(?:[.,]\d+)?$/.test(rate.trim()) ? Number(rate.replace(",", ".")) : 0;
  const offers = validOffers(sunset.result, nights);
  const busy = flights.busy || sunset.busy || hotel.busy;
  function lookupAll() {
    flights.lookup();
    if (sunsetValid) sunset.lookup();
    if (intValid) hotel.lookup();
  }
  return <>
    {city && showFlight && <div className="mt-3 text-sm">
      <button type="button" className="bg-stone-800 px-3 py-2 text-white disabled:opacity-50"
        disabled={busy || (!sunsetValid && !intValid) || !["CPH", "BLL", "AAL"].includes(fromAirportCode)}
        onClick={lookupAll}>Hent fly og hotel</button>
      <p>Vi bruger den billigste tur/retur på dine datoer. Sunset kræver din egen eurokurs.</p>
    </div>}
    <BestEstimate values={trip} flight={flight} sunset={offers.find(o => o.nights === nights)}
      stay={hotel.result?.stay} dkkPerEuro={dkkPerEuro} />
    {city && <SunsetPrices values={trip} flight={flight} name={city[1]} valid={sunsetValid} {...sunset}
      result={sunset.result && { ...sunset.result, offers }} rate={rate} setRate={setRate} dkkPerEuro={dkkPerEuro} />}
    {showFlight && <FlightExamples {...flights} />}
    {lisbon && <HotelExample values={trip} flight={flight} valid={intValid} {...hotel} />}
    <HotelCatalog values={trip} flight={flight} />
  </>;
}
