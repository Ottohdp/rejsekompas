import { NextResponse } from "next/server";
import { findBestPeriods, type ObservedPrice } from "@/lib/bestPeriods";
import { getSearchHistory } from "@/lib/searchHistory";

// POST /api/best-periods
// Body: { destinationId, departureDate, returnDate, flexDays, destinationQuery? }
// Returnerer de billigste perioder i et fleksibelt vindue, baseret på
// helligdage, skoleferier, ugedag, sæson og (hvis tilgængelige) historiske
// priser. Deterministisk — ingen live API-kald.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Gyldigt JSON-require påkrævet" }, { status: 400 });
  }
  const destinationId = String(body.destinationId ?? "");
  const departureDate = String(body.departureDate ?? "");
  const returnDate = String(body.returnDate ?? "");
  const flexDays = Number(body.flexDays ?? 0);

  if (!destinationId || !departureDate || !returnDate) {
    return NextResponse.json(
      { error: "destinationId, departureDate og returnDate er påkrævet" },
      { status: 400 }
    );
  }

  // Hent historiske priser for destinationen (hvis nogen er gemt).
  const history = getSearchHistory(destinationId);
  const observed: ObservedPrice[] = history.map((h) => ({
    departureDate: h.departureDate,
    totalBasisDKK: h.totalBasisDKK,
    fetchedAt: h.fetchedAt,
  }));

  const periods = findBestPeriods(
    { destinationId, baseDepartureDate: departureDate, baseReturnDate: returnDate, flexDays, observed },
    5
  );

  return NextResponse.json({
    destinationId,
    flexDays,
    hasHistoricalData: observed.length > 0,
    periods,
  });
}
