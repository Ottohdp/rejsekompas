import { fetchSunsetPrices, sunsetBlocked, SUNSET_CITIES, type SunsetOffer } from "@/lib/sunsetHotels";
import { travelSearchInputSchema } from "@/lib/validation";

// Live hotel prices from the sunset platform (9 cities). Reads are serialized
// and cached: the platform throttles bursts, and one search per city is enough.
const ttl = 30 * 60_000;
type Snapshot = { source: string; fetchedAt: string; offers: SunsetOffer[] };
const cache = new Map<string, Snapshot>();
let nextRead = 0;
let busy = false;

export async function POST(request: Request) {
  const fail = (status: number) => new Response(null, { status });
  if (process.env.NODE_ENV !== "development") return fail(404);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(400);
  const body = await request.json().catch(() => null);
  const parsed = travelSearchInputSchema.safeParse(body);
  if (!parsed.success) return fail(400);
  const { departureDate, returnDate, travelersAdults } = parsed.data;
  const city = SUNSET_CITIES.find(c => c.key === body.cityKey);
  // Flex searches use the form's base dates; offsets are applied only when the
  // trip is scored, so the dates shown to the user are the ones to look up.
  if (!city || travelersAdults > 6) return fail(400);
  const nights = (Date.parse(returnDate) - Date.parse(departureDate)) / 86400000;
  if (!Number.isInteger(nights) || nights < 1 || nights > 30) return fail(400);

  const key = `${city.key}:${departureDate}:${returnDate}:${travelersAdults}`;
  const now = Date.now();
  cache.forEach((value, k) => { if (Date.parse(value.fetchedAt) + ttl <= now) cache.delete(k); });
  const previous = cache.get(key);
  if (previous) return Response.json(previous);
  if (busy || sunsetBlocked() || now < nextRead || cache.size >= 60) return fail(429);
  busy = true;
  nextRead = now + 4000;
  try {
    const offers = await fetchSunsetPrices(city, {
      from: departureDate, to: returnDate, adults: travelersAdults, children: 0,
    });
    const result = { source: city.baseUrl, fetchedAt: new Date().toISOString(), offers };
    if (offers.length) cache.set(key, result);
    return Response.json(result);
  } catch {
    return fail(502);
  } finally {
    busy = false;
  }
}
