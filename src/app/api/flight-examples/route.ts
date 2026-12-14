/**
 * Flight price examples — development-only endpoint.
 *
 * Returns example flight prices from AirHint for a given route and date.
 * Only available in development (returns 404 in production).
 * Never feeds these rows to scoring; they are for UI comparison only.
 */
import { parseMonth } from "@/lib/airhint";
import { hotelAirport } from "@/lib/hotelFlights";
import { EXTERNAL_DESTINATION_CODES, listDestinations } from "@/lib/mockOffers";
import { travelSearchInputSchema } from "@/lib/validation";

// A development-only, user-triggered comparison. Never feed these rows to scoring.
type Snapshot = { rows: ReturnType<typeof parseMonth>; fetchedAt: string };
const months = new Map<string, { until: number; pending: Promise<Snapshot> }>();
let pausedUntil = 0;

async function load(source: string): Promise<Snapshot> {
  const response = await fetch(source, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Unavailable");
  const rows = parseMonth(await response.text(), source);
  if (!rows.length) throw new Error("No verifiable rows");
  return { rows, fetchedAt: new Date().toISOString() };
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const invalid = () => Response.json({ error: "Vælg en konkret by og en gyldig datoperiode." }, { status: 400 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return invalid();
  const input = travelSearchInputSchema.safeParse(await request.json().catch(() => null));
  // Base dates: flexible searches still price the exact dates shown on the form.
  if (!input.success) return invalid();
  const { fromAirportCode, destinationQuery, departureDate, returnDate, destinationId } = input.data;
  const city = listDestinations().find(d => [d.nameDa, d.nameEn].some(name =>
    name.toLowerCase() === destinationQuery.trim().toLowerCase()));
  if ((destinationId && destinationId !== city?.id) || !["CPH", "BLL", "AAL"].includes(fromAirportCode)) return invalid();
  const to = hotelAirport(destinationQuery) ?? (city && EXTERNAL_DESTINATION_CODES[city.id]?.flight);
  if (!to || to === fromAirportCode) return invalid();
  const source = `https://deals.airhint.com/cheapest-deals/return/${fromAirportCode}/${to}/${Number(departureDate.slice(5,7))}`;
  const unavailable = () => Response.json({ error: "Ingen læsbar pristabel lige nu." }, { status: 503 });
  let entry = months.get(source);
  if (!entry || entry.until <= Date.now()) {
    if (pausedUntil > Date.now()) return unavailable();
    entry = { until: Date.now() + 900_000, pending: load(source) };
    months.set(source, entry);
  }
  try {
    const { rows, fetchedAt } = await entry.pending;
    const month = rows.filter(row => row.depart.startsWith(departureDate.slice(0,7)));
    const exact = month.filter(row => row.depart === departureDate && row.back === returnDate);
    const distance = (row: typeof month[number]) => Math.abs(Date.parse(row.depart) - Date.parse(departureDate)) +
      Math.abs(Date.parse(row.back) - Date.parse(returnDate));
    const selected = exact.length ? exact : month.sort((a,b) => distance(a) - distance(b));
    return Response.json({ source, fetchedAt, exact: !!exact.length, rows: selected.slice(0,3) });
  } catch {
    months.delete(source);
    pausedUntil = Date.now() + 900_000;
    return unavailable();
  }
}
