import { NextRequest, NextResponse } from "next/server";
import { searchTrips } from "@/lib/searchTrips";
import { travelSearchInputSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => undefined);
    const parsed = travelSearchInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({
        status: "error",
        error: body === undefined ? "Søgningen kunne ikke læses." : parsed.error.issues[0]?.message ?? "Ugyldigt input",
        details: parsed.error.flatten(),
      }, { status: 400 });
    }

    return NextResponse.json(await searchTrips(parsed.data));
  } catch {
    return NextResponse.json({
      status: "error",
      error: "Søgningen kunne ikke gennemføres. Prøv igen om lidt.",
    }, { status: 500 });
  }
}
