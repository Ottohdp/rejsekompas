import { useState } from "react";
import FlightExamples from "./FlightExamples";
import HotelCatalog from "./HotelCatalog";
import HotelExample from "./HotelExample";
import SunsetPrices, { hotelCity } from "./SunsetPrices";
import type { Flight } from "./TripEstimate";
import type { SearchFormValues } from "./defaults";

// SearchForm remounts this whole group on any input change, including rooms and adults.
export default function LocalPrices({ values }: { values: SearchFormValues }) {
  const [flight, setFlight] = useState<Flight>();
  const city = hotelCity(values.destinationQuery);
  const lisbon = city?.[0] === "lisbon";
  const trip = lisbon ? { ...values, destinationQuery: "Lissabon" } : values;
  return <>
    {lisbon && <p className="mt-2 text-sm">Hent både AirHint og hotelpriser for at se fly + hotel.
      Vi bruger den billigste tur/retur på dine datoer. Sunset kræver din egen eurokurs.</p>}
    <SunsetPrices values={trip} flight={flight} />
    {(!city || lisbon) && values.destinationQuery.trim() &&
      <FlightExamples values={trip} onFlight={setFlight} />}
    {lisbon && <HotelExample values={trip} flight={flight} />}
    <HotelCatalog values={trip} flight={flight} />
  </>;
}
