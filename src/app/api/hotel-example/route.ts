/**
 * Hotel price example — development-only endpoint.
 *
 * Returns example hotel rates from lisbon-hotel.org (Sunset Hotels family).
 * Only available in development (returns 404 in production).
 * Local, on-demand observation only. No API credentials, cookies or checkout.
 */
import { hotelPage, parseStay, propertyId } from "@/lib/lisbonHotel";
import { travelSearchInputSchema, type TravelSearchInputDTO } from "@/lib/validation";

// Local, on-demand observation only. No API credentials, cookies or checkout.
const ttl = 15 * 60_000;
const cache = new Map<string, { expires: number; pending: ReturnType<typeof load> }>();
let pausedUntil = 0;

async function load(source: string, input: TravelSearchInputDTO) {
  const page = await fetch(source, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!page.ok) throw new Error("Unavailable");
  const stay = parseStay(await page.text(), input);
  return { stay, source, fetchedAt: new Date().toISOString() };
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const invalid = () => new Response(null, { status: 400 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return invalid();
  const parsed = travelSearchInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid();
  const { destinationQuery, destinationId, departureDate, returnDate, travelersAdults, rooms } = parsed.data;
  // Base dates again: a flexible search still books against the dates on the form.
  if (!/^(lissabon|lisbon|lisboa)$/i.test(destinationQuery.trim()) ||
      (destinationId && destinationId !== "lisbon") || travelersAdults > 4 || rooms !== Math.ceil(travelersAdults / 2)) return invalid();

  // This seller suggests rooms from party size. parseStay checks the actual room count independently.
  const params = new URLSearchParams({ lang: "en", codice: propertyId, checkin: departureDate,
    checkout: returnDate, pax: String(travelersAdults), children: "0" });
  const source = `${hotelPage}?${params}`;
  const unavailable = () => new Response(null, { status: 503 });
  const now = Date.now();
  cache.forEach((value, key) => { if (value.expires <= now) cache.delete(key); });
  let entry = cache.get(source);
  if (!entry) {
    if (pausedUntil > now || cache.size >= 12) return unavailable();
    entry = { expires: now + ttl, pending: load(source, parsed.data) };
    cache.set(source, entry);
  }
  try {
    return Response.json(await entry.pending);
  } catch {
    cache.delete(source);
    pausedUntil = Date.now() + ttl;
    return unavailable();
  }
}
