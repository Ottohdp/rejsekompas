import { NextResponse } from "next/server";
import { getSearchHistory, addSearchHistory, getPriceTrend } from "@/lib/searchHistory";
import { travelSearchInputSchema } from "@/lib/validation";

// GET /api/search-history?destinationId=phuket
// Returnerer prishistorik for en destination.
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const destinationId = searchParams.get("destinationId");

  if (!destinationId) {
    return NextResponse.json(
      { error: "destinationId påkræves som query-parameter" },
      { status: 400 }
    );
  }

  const history = getSearchHistory(destinationId);
  const trend = getPriceTrend(destinationId);

  return NextResponse.json({
    destinationId,
    entries: history,
    trend,
  });
}

// POST /api/search-history
// Gemmer en søgning til historikken.
export async function POST(request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const parsed = travelSearchInputSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Ugyldigt søgeinput" },
      { status: 400 }
    );
  }

  const { destinationId, destinationQuery, departureDate, returnDate } = parsed.data;

  // Vi har ikke totalBasisDKK her — den kommer fra søgeresultatet.
  // Kalderen skal sende den separat hvis den vil gemme prishistorik.
  const totalBasisDKK = typeof body?.totalBasisDKK === "number" ? body.totalBasisDKK : 0;
  const flightBasisDKKTotal = typeof body?.flightBasisDKKTotal === "number" ? body.flightBasisDKKTotal : 0;
  const hotelBasisDKKTotal = typeof body?.hotelBasisDKKTotal === "number" ? body.hotelBasisDKKTotal : 0;

  addSearchHistory({
    destinationId: destinationId ?? destinationQuery,
    destinationLabel: destinationQuery,
    departureDate,
    returnDate,
    totalBasisDKK,
    flightBasisDKKTotal,
    hotelBasisDKKTotal,
    fetchedAt: Date.now(),
  });

  return NextResponse.json({ ok: true });
}
