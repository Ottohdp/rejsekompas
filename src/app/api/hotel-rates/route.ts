import { byCity } from "@/lib/hotelCatalog";
import { readRates, type Rate } from "@/lib/hotelRates";
import { hotelPage } from "@/lib/lisbonHotel";
import { travelSearchInputSchema } from "@/lib/validation";

// One read at a time across local tabs. The browser owns the queue and can stop it.
const ttl = 15 * 60_000;
type Snapshot = { source: string; fetchedAt: string; rate: Rate | null };
const cache = new Map<string, Snapshot>();
let nextRead = 0;
let pausedUntil = 0;
let busy = false;

export async function POST(request: Request) {
  const fail = (status: number) => new Response(null, { status });
  if (process.env.NODE_ENV !== "development") return fail(404);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(400);
  const body = await request.json().catch(() => null);
  const parsed = travelSearchInputSchema.safeParse(body);
  if (!parsed.success) return fail(400);
  const { destinationQuery, destinationId, departureDate, returnDate, travelersAdults, rooms } = parsed.data;
  const hotel = byCity(destinationQuery).find(h => h.id === body.hotelId);
  // Flex mode uses the base dates (offsets are added only when the trip is scored), so a
  // flexible search still looks up real rates for the dates shown to the user.
  if (!hotel || destinationId || travelersAdults > 4 || rooms > 2 || rooms > travelersAdults) return fail(400);
  const params = new URLSearchParams({ lang: "en", codice: hotel.id, checkin: departureDate,
    checkout: returnDate, pax: String(travelersAdults), children: "0" });
  const source = `${hotelPage}?${params}`;
  const key = `${source}:${rooms}`;
  const now = Date.now();
  cache.forEach((value, k) => { if (Date.parse(value.fetchedAt) + ttl <= now) cache.delete(k); });
  const previous = cache.get(key);
  if (previous) return Response.json(previous);
  if (now < pausedUntil || cache.size >= 150) return fail(503);
  if (busy || now < nextRead) return fail(429);
  busy = true;
  nextRead = now + 2000;
  try {
    const page = await fetch(source, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (page.status === 403 || page.status === 429 || page.status >= 500) {
      pausedUntil = Date.now() + ttl;
      return fail(503);
    }
    if (!page.ok) return fail(502);
    const html = await page.text();
    if (/cf-turnstile|<title>Just a moment/i.test(html)) {
      pausedUntil = Date.now() + ttl;
      return fail(503);
    }
    const result = { source, fetchedAt: new Date().toISOString(), rate: readRates(html, parsed.data, hotel) };
    cache.set(key, result);
    return Response.json(result);
  } catch {
    return fail(502);
  } finally { busy = false; }
}
