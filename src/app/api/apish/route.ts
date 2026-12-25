import { isLocalApishRequest, lookupApish, parseApishQuery } from "@/lib/apish/server";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isLocalApishRequest(request)) return Response.json({ error: "not_found" }, { status: 404, headers });
  const query = parseApishQuery(await request.json().catch(() => null));
  if (!query) return Response.json({ error: "invalid_input" }, { status: 400, headers });
  try {
    return Response.json(await lookupApish(query), { headers });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}
