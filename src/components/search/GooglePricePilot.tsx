"use client";

import { useRef, useState } from "react";
import type { SearchFormValues } from "./defaults";

const eur = new Intl.NumberFormat("da-DK", { style: "currency", currency: "EUR", currencyDisplay: "code", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("da-DK");
const timestamp = new Intl.DateTimeFormat("da-DK", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Copenhagen" });
const reviewDate = new Intl.DateTimeFormat("da-DK", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const buttonClass = "date-mode-btn border border-border disabled:opacity-60 disabled:cursor-not-allowed";

type Flights = {
  kind: "flights";
  fetchedAt: string;
  rows: { airline: string; price: number; stops: number | null; searchUrl: string | null }[];
};

type Hotels = {
  kind: "hotels";
  fetchedAt: string;
  rows: { name: string; nightlyPrice: number | null; rating: number | null; reviewCount: number | null; propertyToken: string | null; url: string | null }[];
};

type Reviews = {
  kind: "reviews";
  rows: { id: string; rating: number | null; date: string | null; hasText: boolean; url: string | null }[];
  nextCursor: string | null;
  rating: number | null;
  reviewCount: number | null;
};

type PilotRequest = { kind: "flights" | "hotels"; input: SearchFormValues }
  | { kind: "reviews"; propertyToken: string; cursor?: string };
type PilotResult = Flights | Hotels | Reviews;

class PilotError extends Error {}

async function postPilot<Result extends PilotResult>(body: PilotRequest & { kind: Result["kind"] }): Promise<Result> {
  const response = await fetch("/api/apish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) {
    if (result?.error === "invalid_input") {
      throw new PilotError(body.kind === "reviews" ? "Søg hotelpriser igen, og prøv derefter på ny." : "Tjek byen og dine søgevalg, og prøv igen.");
    }
    if (result?.error === "not_found") throw new PilotError("Piloten er ikke tilgængelig her.");
  }
  if (!response.ok || result?.kind !== body.kind || !Array.isArray(result.rows)) throw new Error();
  return result;
}

function ReferenceLink({ url, label }: { url: string | null; label: string }) {
  if (!url?.startsWith("https://")) return null;
  return <a className="underline" href={url} target="_blank" rel="noopener noreferrer">{label}</a>;
}

function FetchedAt({ value }: { value: string }) {
  const date = new Date(value);
  return <p className="travel-search-help">Hentet: {Number.isNaN(date.getTime()) ? "tidspunkt ukendt" : <time dateTime={value}>{timestamp.format(date)} (dansk tid)</time>}</p>;
}

function usePilotRequest<Result extends PilotResult>() {
  const [results, setResults] = useState<Result>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);

  async function search(body: PilotRequest & { kind: Result["kind"] }, merge?: (previous: Result, next: Result) => Result) {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    if (!merge) setResults(undefined);
    setError(undefined);
    try {
      const next = await postPilot<Result>(body);
      setResults((previous) => previous && merge ? merge(previous, next) : next);
    } catch (issue) {
      setError(issue instanceof PilotError && issue.message ? issue.message : "Prøv igen om lidt.");
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return { results, loading, error, search };
}

type PriceSearchProps = { values: SearchFormValues; blocked: boolean };

type PriceRequest<Result extends PilotResult> = ReturnType<typeof usePilotRequest<Result>>;

function BudgetReference({ values, flights, hotels }: { values: SearchFormValues; flights?: Flights; hotels?: Hotels }) {
  if (!flights || !hotels) return null;
  const nights = (Date.parse(values.returnDate) - Date.parse(values.departureDate)) / 86400000;
  const flight = flights.rows.filter((row) => Number.isFinite(row.price) && row.price > 0).sort((a, b) => a.price - b.price)[0];
  const hotel = hotels.rows.filter((row) => row.nightlyPrice !== null && Number.isFinite(row.nightlyPrice) && row.nightlyPrice > 0).sort((a, b) => a.nightlyPrice! - b.nightlyPrice!)[0];
  if (!flight || !hotel || !hotel.nightlyPrice || !Number.isInteger(nights) || nights < 1 || values.rooms !== 1) {
    return <p className="travel-search-help">Budgetoverslag kan ikke beregnes: Der mangler sammenlignelige startpriser.</p>;
  }
  // Nationalbanken: EUR central rate, not a quoted exchange rate.
  const rate = 7.46038;
  const estimate = (flight.price + hotel.nightlyPrice * nights) * rate;
  const budget = values.budgetBasisFlightHotelDKK;
  if (!Number.isFinite(estimate) || !Number.isFinite(budget) || budget <= 0) return null;
  return (
    <section className="mt-3 text-sm" aria-label="Vejledende budgetoverslag">
      <strong>Vejledende regneeksempel, ikke et rejsetilbud</strong>
      <p>{values.departureDate} til {values.returnDate} · {values.travelersAdults} voksne · 1 værelse · {nights} nætter</p>
      <p>{flight.airline}: {eur.format(flight.price)} for alle rejsende + {hotel.name}: {eur.format(hotel.nightlyPrice)} × {nights} nætter</p>
      <p>Ca. {decimal.format(Math.round(estimate))} DKK · {estimate <= budget ? "Inden for budgettet i regneeksemplet" : "Over budgettet i regneeksemplet"} ({decimal.format(budget)} DKK).</p>
      <p className="travel-search-help">To uafhængige startpriser; hotellets natpris er ganget med antal nætter. Skatter, gebyrer, bagage, den faktiske returrejse og den samlede pris er ikke verificeret. Omregnet med centralkurs 7,46038 DKK/EUR fra <a className="underline" href="https://www.nationalbanken.dk/da/vores-arbejde/stabile-priser-pengepolitik-og-dansk-oekonomi/valutakurser" target="_blank" rel="noopener noreferrer">Nationalbanken</a>, ikke en live betalingskurs.</p>
    </section>
  );
}

function FlightAndBudget({ values, blocked, hotels }: PriceSearchProps & { hotels?: Hotels }) {
  const request = usePilotRequest<Flights>();
  return <>
    <FlightPrices values={values} blocked={blocked} request={request} />
    <BudgetReference values={values} flights={request.results} hotels={hotels} />
  </>;
}

function PriceReferences({ values, blocked }: PriceSearchProps) {
  const request = usePilotRequest<Hotels>();
  return <>
    <FlightAndBudget key={String(values.wishes.directFlight)} values={values} blocked={blocked} hotels={request.results} />
    <HotelPrices values={values} blocked={blocked} request={request} />
  </>;
}

function FlightPrices({ values, blocked, request }: PriceSearchProps & { request: PriceRequest<Flights> }) {
  const { results, loading, error, search } = request;

  return (
    <section className="mt-3 text-sm" aria-label="Flypriser">
      <p className="travel-search-help">Fly: Vejledende startpriser for en returrejse for alle rejsende.</p>
      <button type="button" className={buttonClass} disabled={blocked || loading} onClick={() => search({ kind: "flights", input: values })}>Søg flypriser</button>
      {loading && <p role="status">Henter flypriser …</p>}
      {error && <p className="travel-alert" role="alert">Flypriserne kunne ikke hentes. {error}</p>}
      {results && (
        <>
          <FetchedAt value={results.fetchedAt} />
          {results.rows.length === 0 ? <p role="status">Ingen flypriser fundet for de valgte datoer.</p> : (
            <ul className="mt-2 space-y-2">
              {results.rows.map((row, index) => (
                <li key={index}>
                  <strong>{row.airline}</strong> · {eur.format(row.price)} · {row.stops === null ? "antal stop ukendt" : `${row.stops} stop`}{" "}
                  <ReferenceLink url={row.searchUrl} label="Se flysøgning hos Google" />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function describeRating(rating: number | null) {
  return rating === null ? "Bedømmelse ukendt" : `${decimal.format(rating)} af 5`;
}

function RatingSummary({ rating, reviewCount }: { rating: number | null; reviewCount: number | null }) {
  return <>{describeRating(rating)} · {reviewCount === null ? "antal anmeldelser ukendt" : `${decimal.format(reviewCount)} ${reviewCount === 1 ? "anmeldelse" : "anmeldelser"}`}</>;
}

function ReviewDate({ value }: { value: string | null }) {
  if (!value) return "dato ukendt";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : <time dateTime={value}>{reviewDate.format(date)}</time>;
}

function HotelReviews({ propertyToken }: { propertyToken: string }) {
  const { results, loading, error, search } = usePilotRequest<Reviews>();
  const cursor = results?.nextCursor;

  function loadMore(cursor: string) {
    return search({ kind: "reviews", propertyToken, cursor }, (previous, next) => ({
      ...next,
      rows: Array.from(new Map([...previous.rows, ...next.rows].map((row) => [row.id, row])).values()),
      rating: next.rating ?? previous.rating,
      reviewCount: next.reviewCount ?? previous.reviewCount,
      nextCursor: next.nextCursor === cursor ? null : next.nextCursor,
    }));
  }

  return (
    <div className="mt-2">
      {!results && <button type="button" className={buttonClass} disabled={loading} onClick={() => search({ kind: "reviews", propertyToken })}>Se anmeldelser</button>}
      {loading && <p role="status">Henter anmeldelser …</p>}
      {error && <p className="travel-alert" role="alert">Anmeldelserne kunne ikke hentes. {error}</p>}
      {results && (
        <>
          {(results.rating !== null || results.reviewCount !== null) && (
            <p>Samlet for hotellet: <RatingSummary rating={results.rating} reviewCount={results.reviewCount} /></p>
          )}
          {results.rows.length === 0 ? <p role="status">Ingen anmeldelser fundet for hotellet.</p> : (
            <ul className="mt-2 space-y-2">
              {results.rows.map((row) => (
                <li key={row.id}>
                  <p>{describeRating(row.rating)} · <ReviewDate value={row.date} /></p>
                  <p>{row.hasText ? "Tekst findes hos Google" : "Ingen anmeldelsestekst oplyst"}</p>
                  <ReferenceLink url={row.url} label="Se anmeldelse hos Google" />
                </li>
              ))}
            </ul>
          )}
          {cursor && <button type="button" className={buttonClass} disabled={loading} onClick={() => loadMore(cursor)}>Flere anmeldelser</button>}
        </>
      )}
    </div>
  );
}

function HotelPrices({ values, blocked, request }: PriceSearchProps & { request: PriceRequest<Hotels> }) {
  const { results, loading, error, search } = request;

  return (
    <section className="mt-3 text-sm" aria-label="Hotelpriser">
      <p className="travel-search-help">Hotel: Fra-priser pr. nat for ét værelse. Hotellet søges på de valgte datoer, uafhængigt af flyets ankomstdato.</p>
      <button type="button" className={buttonClass} disabled={blocked || loading} onClick={() => search({ kind: "hotels", input: values })}>Søg hotelpriser</button>
      {loading && <p role="status">Henter hotelpriser …</p>}
      {error && <p className="travel-alert" role="alert">Hotelpriserne kunne ikke hentes. {error}</p>}
      {results && (
        <>
          <FetchedAt value={results.fetchedAt} />
          {results.rows.length === 0 ? <p role="status">Ingen hotelpriser fundet for de valgte datoer.</p> : (
            <ul className="mt-2 space-y-2">
              {results.rows.map((row, index) => (
                <li key={index}>
                  <strong>{row.name}</strong> · {row.nightlyPrice === null ? "Pris pr. nat ukendt" : `Fra ${eur.format(row.nightlyPrice)} pr. nat`}
                  <p><RatingSummary rating={row.rating} reviewCount={row.reviewCount} /></p>
                  <ReferenceLink url={row.url} label="Se hotel hos Google" />
                  {row.propertyToken && <HotelReviews propertyToken={row.propertyToken} />}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export default function GooglePricePilot({ values }: { values: SearchFormValues }) {
  const { dateMode, departureDate, returnDate, travelersAdults, rooms, fromAirportCode, destinationQuery, destinationId } = values;
  const key = JSON.stringify([dateMode, departureDate, returnDate, travelersAdults, rooms, fromAirportCode, destinationQuery, destinationId]);
  const blockedReason = !destinationQuery?.trim() ? "Indtast en by som destination."
    : dateMode !== "fixed" ? "Vælg faste datoer for at bruge prisreferencerne."
    : !departureDate || !returnDate || returnDate <= departureDate ? "Vælg en afrejsedato og en senere returdato."
    : rooms !== 1 ? "Vælg ét værelse under Flere søgevalg."
    : null;

  return (
    <details className="travel-advanced">
      <summary>Prisreferencer fra Google via API.SH (pilot)</summary>
      <p className="travel-search-help">Kun til orientering: Priserne er ikke verificeret og kan ikke bookes her.</p>
      {blockedReason && <p className="travel-search-help" role="status">{blockedReason}</p>}
      <PriceReferences key={key} values={values} blocked={!!blockedReason} />
    </details>
  );
}
