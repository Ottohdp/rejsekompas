// Trip.com flight adapter backed by the local Trip.com scraper service
// (http://localhost:8000). Only active when ENABLE_SCRAPING=true.
//
// The scraper exposes /flights/calendar?origin=XXX&destination=YYY which
// returns a 7-day price calendar in USD. We expand that calendar into
// canonical FlightOffer rows for the requested departure window and convert
// USD -> DKK at a fixed rate (same rate the hotel scraper uses).
//
// Fallback chain when the service is down: empty result + error string, so
// the flight manager can fall through to the next adapter.

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";

type CalendarDay = {
  date: string;
  price: number | null;
  currency: string | null;
  is_direct: boolean | null;
  note: string | null;
};

type CalendarResponse = {
  origin?: { code?: string; name?: string; country?: string };
  destination?: { code?: string; name?: string; country?: string };
  currency?: string;
  start_date?: string;
  end_date?: string;
  lowest?: { date?: string; price?: number } | null;
  count?: number;
  results?: CalendarDay[];
};

type AirportEntry = {
  code?: string | null;
  airport_code?: string | null;
  city_code?: string | null;
  name?: string | null;
  city?: string | null;
  kind?: string | null;
  airports?: AirportEntry[] | null;
  cities?: AirportEntry[] | null;
};

type AirportResponse = {
  results?: AirportEntry[];
};

/** Pull a usable 3-letter IATA code out of one airport-search result. */
function iataFromEntry(entry: AirportEntry | null | undefined): string | null {
  if (!entry) return null;
  const direct = [entry.code, entry.airport_code, entry.city_code];
  for (const candidate of direct) {
    if (typeof candidate === "string" && /^[A-Za-z]{3}$/.test(candidate)) {
      return candidate.toUpperCase();
    }
  }
  // Place-kind results (e.g. "Gran Canaria") expose the code only on the
  // nested airport objects.
  for (const nested of [...(entry.airports ?? []), ...(entry.cities ?? [])]) {
    const code = iataFromEntry(nested);
    if (code) return code;
  }
  return null;
}

const USD_TO_DKK = 7.0;
const SERVICE_BASE = "http://localhost:8000";
const AIRPORT_TIMEOUT_MS = 5000;
const CALENDAR_TIMEOUT_MS = 10000;

/** Add `days` to an ISO date (YYYY-MM-DD), returning an ISO date. */
function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole nights between two ISO dates. */
function nightsBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export class HeadlessFlightScraper implements FlightAdapter {
  readonly kind = "scraping" as const;
  readonly name = "headless-flight-scraper";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
  }): Promise<SearchResult<FlightOffer>> {
    if (!env.enableScraping) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "scraping disabled",
      };
    }

    const { fromAirportCode, departDate, returnDate, destinationId } = input;
    if (!fromAirportCode || !departDate || !returnDate) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "missing search parameters",
      };
    }

    const toCode = await this.resolveAirportCode(destinationId);
    if (!toCode) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: `could not resolve an IATA code for destination "${destinationId ?? ""}"`,
      };
    }

    let calendar: CalendarResponse;
    try {
      calendar = await this.fetchCalendar(fromAirportCode.toUpperCase(), toCode);
    } catch (e: unknown) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }

    const days = calendar.results ?? [];
    if (days.length === 0) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "Trip.com calendar returned no days",
      };
    }

    const nights = nightsBetween(departDate, returnDate) || 7;
    const requestedReturn = returnDate || addDays(departDate, nights);

    // Trip.com gives us per-departure-date cheapest prices, not a fixed
    // depart/return pair. Keep every priced day whose return date still
    // respects a sane trip length, and let the scorer pick.
    const items: FlightOffer[] = [];
    for (const day of days) {
      if (day.price === null || day.price === undefined) continue;
      if (day.currency && day.currency !== "USD") continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) continue;

      const outbound = day.date;
      const inbound = requestedReturn;
      // Skip departures that would leave no room for the return leg.
      if (nightsBetween(outbound, inbound) <= 0) continue;

      items.push(this.toFlightOffer(day, fromAirportCode.toUpperCase(), toCode, inbound));
    }

    if (items.length === 0) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "no priced departure days in the Trip.com calendar",
      };
    }

    // Cheapest first so the manager's price gate keeps the best rows.
    items.sort((a, b) => a.priceBasisDKKPerAdult - b.priceBasisDKKPerAdult);

    return {
      items,
      source: "scraping",
      adapter: this.name,
      usedMock: false,
    };
  }

  /** Resolve a destination name / city / IATA code to an IATA code. */
  private async resolveAirportCode(destination: string | null | undefined): Promise<string | null> {
    const raw = (destination ?? "").trim();
    if (!raw) return null;

    // Already looks like an IATA code.
    if (/^[A-Za-z]{3}$/.test(raw)) return raw.toUpperCase();

    let data: AirportResponse;
    try {
      const res = await fetch(
        `${SERVICE_BASE}/flights/airports?query=${encodeURIComponent(raw)}`,
        { signal: AbortSignal.timeout(AIRPORT_TIMEOUT_MS) }
      );
      if (!res.ok) return null;
      data = (await res.json()) as AirportResponse;
    } catch {
      return null;
    }

    const results = data.results ?? [];
    const tokens = raw
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);

    // Prefer an airport whose name or city mentions a query token, so that a
    // place result listing several airports (e.g. "Gran Canaria" ->
    // LPA/TFN/...) resolves to the matching one rather than the first.
    for (const entry of results) {
      const nested = entry.airports ?? [];
      const match = nested.find((a) => {
        const hay = `${a.name ?? ""} ${a.city ?? ""}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      });
      const code = iataFromEntry(match) ?? iataFromEntry(entry);
      if (code) return code;
    }

    return null;
  }

  /** Fetch the 7-day price calendar from the local Trip.com service. */
  private async fetchCalendar(origin: string, destination: string): Promise<CalendarResponse> {
    const url = `${SERVICE_BASE}/flights/calendar?origin=${encodeURIComponent(
      origin
    )}&destination=${encodeURIComponent(destination)}`;

    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(CALENDAR_TIMEOUT_MS) });
    } catch (e: unknown) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        throw new Error("Trip.com scraper service timeout");
      }
      throw new Error("Trip.com scraper service unavailable");
    }

    if (!res.ok) {
      throw new Error(`Trip.com scraper returned HTTP ${res.status}`);
    }

    return (await res.json()) as CalendarResponse;
  }

  /** Map one calendar day onto the canonical FlightOffer shape. */
  private toFlightOffer(
    day: CalendarDay,
    fromCode: string,
    toCode: string,
    returnDate: string
  ): FlightOffer {
    const priceUsd = day.price as number;
    const priceDKK = Math.round(priceUsd * USD_TO_DKK);

    return {
      id: `trip_${fromCode}_${toCode}_${day.date}`,
      destinationId: toCode,
      // The calendar endpoint has no carrier breakdown.
      airline: "Flere selskaber",
      direct: day.is_direct ?? false,
      departAirportCode: fromCode,
      departDate: day.date,
      arriveDate: day.date,
      returnDepartDate: returnDate,
      returnArriveDate: returnDate,
      priceBasisDKKPerAdult: priceDKK,
      bookingUrl: this.buildBookingUrl(fromCode, toCode, day.date, returnDate),
      bagageDKK: null,
      transferDKK: null,
      taxesDKK: null,
      mealsDKK: null,
    };
  }

  private buildBookingUrl(
    fromCode: string,
    toCode: string,
    departDate: string,
    returnDate: string
  ): string {
    const params = new URLSearchParams({
      dcity: fromCode,
      acity: toCode,
      ddate: departDate,
      rdate: returnDate,
      flighttype: "rt",
      class: "y",
      adult: "1",
      child: "0",
      infant: "0",
    });
    return `https://www.trip.com/flights/${fromCode.toLowerCase()}-${toCode.toLowerCase()}/?${params.toString()}`;
  }
}
