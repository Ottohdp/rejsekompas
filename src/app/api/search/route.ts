import { NextRequest, NextResponse } from "next/server";
import { searchTrips } from "@/lib/searchTrips";
import { travelSearchInputSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = travelSearchInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          status: "error",
          error: "Ugyldigt input",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const result = await searchTrips(parsed.data);

    if (result.status === "data_utilgængelig") {
      return NextResponse.json({
        status: "data_utilgængelig",
        proposals: [],
        meta: result.meta,
        usedAdapters: result.usedAdapters,
      });
    }

    return NextResponse.json({
      status: "ok",
      proposals: result.proposals,
      meta: result.meta,
      usedAdapters: result.usedAdapters,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Ukendt fejl";
    return NextResponse.json(
      {
        status: "error",
        error: msg,
      },
      { status: 500 }
    );
  }
}
