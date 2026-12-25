import "server-only";
import { z } from "zod";
import { hotelAirport } from "@/lib/hotelFlights";
import { EXTERNAL_DESTINATION_CODES, listDestinations } from "@/lib/mockOffers";

function localPilotOrigin(): URL | null {
  const origin = process.env.__NEXT_PRIVATE_ORIGIN;
  if (process.env.NODE_ENV !== "development" || process.env.APISH_PILOT !== "true" ||
    !process.env.APISH_KEY?.trim() || !origin || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin)) return null;
  const parsed = URL.parse(origin);
  return parsed?.origin === origin ? parsed : null;
}

export function isApishPilotEnabled(): boolean {
  return localPilotOrigin() !== null;
}

export function isLocalApishRequest(request: Request): boolean {
  const origin = localPilotOrigin();
  if (!origin || request.headers.get("host") !== origin.host ||
    request.headers.get("origin") !== origin.origin || request.headers.has("forwarded")) return false;

  // Next can normalize its internal Request URL to localhost; this does not change the required external origin or bind.
  const requestOrigin = new URL(request.url).origin;
  if (requestOrigin !== origin.origin && requestOrigin !== `http://localhost:${origin.port}`) return false;

  // Next 14 adds these values for a direct loopback connection before calling the route.
  return Object.entries({
    "x-forwarded-host": origin.host,
    "x-forwarded-proto": "http",
    "x-forwarded-for": "127.0.0.1",
    "x-forwarded-port": origin.port,
  }).every(([header, expected]) => !request.headers.has(header) || request.headers.get(header) === expected);
}

async function get(path: string, key: string, params = new URLSearchParams()): Promise<unknown> {
  const url = new URL(path, "https://api.api.sh");
  url.search = params.toString();
  url.searchParams.set("raw", "0");
  const response = await fetch(url, {
    method: "GET", headers: { "x-api-key": key }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error("Unavailable");
  return response.json();
}

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

async function checkFreeAccount(key: string, reserve: number): Promise<void> {
  const envelope = object(await get("/v1/account", key));
  const account = object(envelope?.account);
  const credits = object(envelope?.credits);
  const free = credits?.free;
  if (envelope?.success !== true || account?.status !== "active" || account.unlimited !== false ||
    envelope.plan !== null || credits?.plan !== 0 || credits.payg !== 0 ||
    typeof free !== "number" || !Number.isSafeInteger(free) || free < reserve) throw new Error("Unavailable");
}

const stayInputSchema = z.object({
  dateMode: z.literal("fixed"),
  departureDate: z.iso.date(),
  returnDate: z.iso.date(),
  travelersAdults: z.number().int().min(1).max(9),
  rooms: z.literal(1),
  destinationQuery: z.string().trim().min(1),
  destinationId: z.string().nullish(),
});
const flightInputSchema = stayInputSchema.extend({
  fromAirportCode: z.string().trim().regex(/^[A-Za-z]{3}$/).toUpperCase(),
  wishes: z.object({ directFlight: z.boolean().default(false) }).default({ directFlight: false }),
});
const searchSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("flights"), input: flightInputSchema }),
  z.object({ kind: z.literal("hotels"), input: stayInputSchema }),
]).refine(({ input }) => input.returnDate > input.departureDate);
const propertyTokenSchema = z.string().regex(/^[A-Za-z0-9_=-]{1,512}$/);
const cursorSchema = z.string().regex(/^[A-Za-z0-9_+./=-]{1,2048}$/);
const reviewsSchema = z.object({ kind: z.literal("reviews"), propertyToken: propertyTokenSchema, cursor: cursorSchema.optional() });

function pilotAirport(id: string) {
  // The shared catalog uses HHH (Hilton Head) for Hua Hin; API.SH needs HHQ.
  return id === "hua_hin" ? "HHQ" : EXTERNAL_DESTINATION_CODES[id]?.flight;
}

function findDestination(query: string, id?: string | null) {
  const name = query.trim().toLowerCase();
  const catalog = listDestinations();
  const exact = catalog.find((item) => [item.nameDa.toLowerCase(), item.nameEn.toLowerCase()].includes(name));
  const barcelona = name === "barcelona" || name === "bcn";
  const airport = barcelona ? "BCN" : (exact && pilotAirport(exact.id)) || hotelAirport(name);
  if (!airport) return null;
  const match = exact ?? catalog.find((item) => pilotAirport(item.id) === airport);
  if (id != null && id !== (barcelona ? "barcelona" : match?.id)) return null;
  return { airport, city: barcelona ? "Barcelona" : match?.nameEn ?? name };
}

export function parseApishQuery(body: unknown) {
  const review = reviewsSchema.safeParse(body);
  if (review.success) return review.data;
  const parsed = searchSchema.safeParse(body);
  if (!parsed.success) return null;
  const { kind, input } = parsed.data;
  const destination = findDestination(input.destinationQuery, input.destinationId);
  if (!destination || (kind === "flights" && destination.airport === input.fromAirportCode)) return null;
  return { ...parsed.data, destination };
}

function timestamp(value: unknown): string {
  return typeof value === "string" && z.iso.datetime({ offset: true }).safeParse(value).success ? value : new Date().toISOString();
}

function label(value: unknown): string | null {
  return typeof value === "string" && value.length <= 250 && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() || null : null;
}

function positive(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function nonnegativeInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

type Query = NonNullable<ReturnType<typeof parseApishQuery>>;

async function flights(query: Extract<Query, { kind: "flights" }>, key: string) {
  const { input, destination } = query;
  const binding = { origin: input.fromAirportCode, destination: destination.airport, depart: input.departureDate, return: input.returnDate };
  const params = new URLSearchParams({ ...binding, adults: String(input.travelersAdults), cabin: "economy", currency: "EUR" });
  if (input.wishes.directFlight) params.set("stops", "nonstop");
  const payload = object(await get("/google-flights/v1/search", key, params));
  if (payload?.currency !== "EUR" || !Object.entries(binding).every(([name, value]) => payload[name] === value) ||
    object(payload.applied_filters)?.adults !== input.travelersAdults || !Array.isArray(payload.flights)) throw new Error("Unavailable");

  const rows = payload.flights.flatMap((item: unknown) => {
    const row = object(item);
    const airline = label(row?.airline);
    const price = positive(row?.price);
    const stops = nonnegativeInteger(row?.stops);
    if (!airline || price === null || (row?.currency != null && row.currency !== "EUR") ||
      (input.wishes.directFlight && stops !== 0)) return [];
    return [{ airline, price, stops, searchUrl: null }];
  });
  return { kind: "flights" as const, fetchedAt: timestamp(payload.fetched_at), rows };
}

function stars(value: unknown): number | null {
  const number = positive(value);
  return number !== null && number <= 5 ? number : null;
}

function googleLink(value: unknown, path: RegExp): string | null {
  if (typeof value !== "string") return null;
  const url = URL.parse(value);
  if (!url || url.origin !== "https://www.google.com" || url.username || url.password || !path.test(url.pathname)) return null;
  return `${url.origin}${url.pathname}`;
}

// A separate one-room price inquiry, not a package or a booking quote.
async function hotels(query: Extract<Query, { kind: "hotels" }>, key: string) {
  const { input, destination } = query;
  const binding = { check_in: input.departureDate, check_out: input.returnDate };
  const params = new URLSearchParams({ q: `hotels in ${destination.city}`, ...binding, adults: String(input.travelersAdults), currency: "EUR" });
  const payload = object(await get("/google/v1/hotels", key, params));
  if (payload?.currency !== "EUR" || !Object.entries(binding).every(([name, value]) => payload[name] === value) ||
    payload.adults !== input.travelersAdults || !Array.isArray(payload.hotels)) throw new Error("Unavailable");

  const rows = payload.hotels.flatMap((item: unknown) => {
    const row = object(item);
    if (!row) return [];
    const name = label(row.name);
    if (!name) return [];
    return [{
      name,
      nightlyPrice: row.currency == null || row.currency === "EUR" || row.currency === "€" ? positive(row.price_value) : null,
      rating: stars(row.rating),
      reviewCount: nonnegativeInteger(row.reviews),
      propertyToken: propertyTokenSchema.safeParse(row.property_token).data ?? null,
      url: googleLink(row.url, /^\/travel\/hotels\/entity\/[\w-]+\/?$/),
    }];
  });
  return { kind: "hotels" as const, fetchedAt: timestamp(payload.fetched_at), rows };
}

function reviewDate(value: unknown): string | null {
  return typeof value === "string" && (z.iso.datetime({ offset: true }).safeParse(value).success ||
    z.iso.date().safeParse(value).success) ? value : null;
}

async function reviews(query: Extract<Query, { kind: "reviews" }>, key: string) {
  const params = new URLSearchParams({ property_token: query.propertyToken, limit: "5", sort: "newest" });
  if (query.cursor) params.set("cursor", query.cursor);
  const payload = object(await get("/google/v1/hotels/reviews", key, params));
  if (payload?.property_token !== query.propertyToken || !Array.isArray(payload.reviews)) throw new Error("Unavailable");

  const rows = payload.reviews.flatMap((item: unknown) => {
    const row = object(item);
    if (!row) return [];
    const id = propertyTokenSchema.safeParse(row.id).data;
    if (!id) return [];
    return [{
      id,
      rating: stars(row.rating),
      date: reviewDate(row.published_at) ?? reviewDate(row.date),
      hasText: typeof row.text === "string" && row.text.trim().length > 0,
      url: googleLink(row.link, /^\/maps\/reviews\/[\w!=.,-]+\/?$/),
    }];
  }).slice(0, 5);
  const place = object(payload.place);
  return {
    kind: "reviews" as const,
    rows,
    nextCursor: cursorSchema.safeParse(payload.next_cursor).data ?? null,
    rating: stars(place?.rating),
    reviewCount: nonnegativeInteger(place?.review_count),
  };
}

async function dispatch(query: Query, key: string) {
  // Reserve the conservative flight cost; the documented examples disagree.
  await checkFreeAccount(key, query.kind === "reviews" ? 1 : 3);
  if (query.kind === "reviews") return reviews(query, key);
  return query.kind === "flights" ? flights(query, key) : hotels(query, key);
}

const pending = new Map<string, ReturnType<typeof dispatch>>();
let tail = Promise.resolve();

export async function lookupApish(query: Query) {
  const key = process.env.APISH_KEY;
  if (!key || !isApishPilotEnabled()) throw new Error("Unavailable");
  const fields = query.kind === "reviews" ? [query.propertyToken, query.cursor] : [
    query.input.departureDate, query.input.returnDate, query.input.travelersAdults,
    ...(query.kind === "flights" ? [query.input.fromAirportCode, query.destination.airport, query.input.wishes.directFlight] : [query.destination.city]),
  ];
  const id = JSON.stringify([key, query.kind, ...fields]);
  const existing = pending.get(id);
  if (existing) return existing;
  if (pending.size >= 4) throw new Error("Unavailable");

  // Keep the account check + data dispatch serial so concurrent local requests cannot reuse the same observed balance.
  const current = tail.then(() => dispatch(query, key)).finally(() => { pending.delete(id); });
  pending.set(id, current);
  tail = current.then(() => {}, () => {});
  return current;
}
