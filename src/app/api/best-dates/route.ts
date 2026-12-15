import { NextRequest, NextResponse } from "next/server";
import { findBestDates } from "@/lib/holidayCalendar";
import { MAX_FLEX_DAYS } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      departureDate,
      returnDate,
      flexDays,
      destinationId,
    } = body as {
      departureDate?: string;
      returnDate?: string;
      flexDays?: number;
      destinationId?: string;
    };

    if (!departureDate || !returnDate) {
      return NextResponse.json(
        { error: "Angiv afgangs- og returdato" },
        { status: 400 }
      );
    }

    const flex = Math.min(
      MAX_FLEX_DAYS,
      Math.max(0, typeof flexDays === "number" ? flexDays : 7)
    );

    const results = findBestDates(
      departureDate,
      returnDate,
      flex,
      5,
      destinationId
    );

    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { error: "Fejl ved beregning af billigste datoer" },
      { status: 500 }
    );
  }
}
