// Makcorps Hotel adapter — destination search via the City API.
//
// Why this shape: Makcorps exposes
//   GET /mapping?name=…   -> resolves a name to a Makcorps id (works on every plan)
//   GET /city?cityid=…    -> all hotels in a city with cheapest vendors (plan gated)
//   GET /hotel?hotelid=…  -> price comparison for ONE hotel (works on every plan)
// The app searches by destination, so we resolve the destination name to a Makcorps
// city id with /mapping and then list the city's hotels with /city.
//
// Plan gating: on the free/trial plan /city answers
//   {"message":"Limit reached. You can upgrade your plan…","success":false}
// which we surface as an error and an empty result, so the manager falls back to mock.
// We never send a destination code as a hotel id — that was the old bug.

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import { cache, cacheKey } from "@/lib/cache";

const BASE_URL = "https://api.makcorps.com";
// Makcorps placetype 10015 = city/place, 10010 = region/island. /city wants a city.
const PLACE_TYPE_CITY = 10015;

// ---------------------------------------------------------------------------
// Parsing helpers (exported for unit tests — no I/O, no config)
// ---------------------------------------------------------------------------

/**
 * Parse a Makcorps price into a number.
 * Handles numbers and strings like "$325", "DKK 2,405", "1.234,56", "1,234.56".
 * Returns null when there is no usable number.
 */
export function parsePrice(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;

  const cleaned = raw.replace(/[^\d.,-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === "." || cleaned === ",") return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  const sepIdx = Math.max(lastComma, lastDot);
  if (sepIdx === -1) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  // A separator with exactly 3 trailing digits is a thousands separator
  // (Makcorps is US-format: "DKK 2,405" = 2405); otherwise it is the decimal mark.
  const trailing = cleaned.length - sepIdx - 1;
  const isDecimal = trailing !== 3;

  let normalized: string;
  if (isDecimal) {
    // The right-most separator is the decimal mark; drop the other one entirely.
    const decimalChar = sepIdx === lastComma ? "," : ".";
    const thousandsChar = sepIdx === lastComma ? "." : ",";
    normalized = cleaned.split(thousandsChar).join("").replace(decimalChar, ".");
  } else {
    normalized = cleaned.replace(/[.,]/g, "");
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Pull the hotel array out of whatever envelope /city returned. */
function extractHotelList(data: unknown): Record<string, unknown>[] | null {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    for (const key of ["hotels", "data", "results", "items", "list"]) {
      if (Array.isArray(obj[key])) return obj[key] as Record<string, unknown>[];
    }
    // Some responses nest the list one level deeper (e.g. { data: { hotels: [...] } }).
    for (const value of Object.values(obj)) {
      if (value && typeof value === "object") {
        const inner = value as Record<string, unknown>;
        if (Array.isArray(inner.hotels)) return inner.hotels as Record<string, unknown>[];
      }
    }
  }
  return null;
}

function asString(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function asNumber(v: unknown): number {
  const n = typeof v === "number" ? v : parsePrice(v);
  return n ?? 0;
}

function reviewCountOf(h: Record<string, unknown>): number {
  if (typeof h.count === "number") return h.count;
  const reviews = h.reviews;
  if (reviews && typeof reviews === "object") {
    const r = reviews as Record<string, unknown>;
    if (typeof r.count === "number") return r.count;
    if (typeof r.total === "number") return r.total;
  }
  return parsePrice(h.reviewCount ?? h.reviewsCount) ?? 0;
}

/**
 * Convert a /city response into canonical HotelOffer[].
 * Field names are read defensively because the exact envelope is plan gated and
 * therefore not observable on the free tier — unknown fields simply fall back.
 * Hotels without a parseable price are dropped (they would score as 0 DKK).
 */
export function parseCityResponse(
  data: unknown,
  ctx: { destinationId?: string | null; checkInDate: string; checkOutDate: string }
): HotelOffer[] {
  const list = extractHotelList(data);
  if (!list) return [];

  const hotels: HotelOffer[] = [];
  for (const h of list) {
    if (!h || typeof h !== "object") continue;
    const name = asString(h.name ?? h.hotelName ?? h.title).trim();
    if (!name) continue;

    const price = parsePrice(h.price ?? h.priceBasisDKKPerRoom ?? h.rate);
    if (price === null) continue; // unusable for scoring

    const rawId = h.hotelId ?? h.hotelid ?? h.id ?? hotels.length;
    const hotelId = typeof rawId === "number" ? String(rawId) : asString(rawId);

    hotels.push({
      id: `mc_${hotelId}_${ctx.checkInDate}`,
      destinationId: ctx.destinationId ?? "",
      name,
      areaLabel: asString(h.area ?? h.location ?? h.areaLabel),
      pool: h.pool === true,
      beachDistanceKm: null,
      rating: asNumber(h.rating),
      reviewCount: reviewCountOf(h),
      checkInDate: ctx.checkInDate,
      checkOutDate: ctx.checkOutDate,
      priceBasisDKKPerRoom: price,
      bookingUrl: asString(h.bookingUrl ?? h.url),
      cityTaxDKKPerPerson: null,
    });
  }

  return hotels;
}

export class MakcorpsAdapter implements HotelAdapter {
  readonly kind = "api" as const;
  readonly name = "makcorps";

  async searchHotels(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
    if (!env.makcorpsKey) {
      return { items: [], source: "api", adapter: this.name, usedMock: false, error: "no key" };
    }

    const destinationName = (input.destinationName ?? "").trim();
    if (!destinationName) {
      // Never fall back to treating a destination code as a hotel id.
      return {
        items: [],
        source: "api",
        adapter: this.name,
        usedMock: false,
        error: "no destination name",
      };
    }

    try {
      const cityId = await this.resolveCityId(destinationName);
      if (!cityId) {
        return {
          items: [],
          source: "api",
          adapter: this.name,
          usedMock: false,
          error: `no Makcorps city id for "${destinationName}"`,
        };
      }

      const url = new URL(`${BASE_URL}/city`);
      url.searchParams.set("cityid", cityId);
      url.searchParams.set("pagination", "0");
      url.searchParams.set("cur", "DKK");
      url.searchParams.set("rooms", "1");
      url.searchParams.set("adults", "2");
      url.searchParams.set("checkin", input.checkInDate);
      url.searchParams.set("checkout", input.checkOutDate);
      url.searchParams.set("api_key", env.makcorpsKey);

      const res = await fetch(url.toString(), { headers: { Accept: "application/json" } });
      const data: unknown = await res.json().catch(() => null);

      // Plan gating and other API errors come back as { message, success:false }.
      const msg =
        data && typeof data === "object" ? asString((data as Record<string, unknown>).message) : "";
      if (!res.ok || msg) {
        return {
          items: [],
          source: "api",
          adapter: this.name,
          usedMock: false,
          error: msg || `Makcorps HTTP ${res.status}`,
        };
      }

      const items = parseCityResponse(data, {
        destinationId: input.destinationId,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
      });

      if (items.length === 0) {
        return {
          items: [],
          source: "api",
          adapter: this.name,
          usedMock: false,
          error: "unrecognised /city response shape",
        };
      }

      return { items, source: "api", adapter: this.name, usedMock: false };
    } catch (e: unknown) {
      return {
        items: [],
        source: "api",
        adapter: this.name,
        usedMock: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }

  /** Resolve a destination name to a Makcorps city id (cached). */
  private async resolveCityId(name: string): Promise<string | null> {
    const key = cacheKey("makcorps-city", name.toLowerCase());
    const cached = cache.get<string>(key);
    if (cached) return cached;

    const url = new URL(`${BASE_URL}/mapping`);
    url.searchParams.set("api_key", env.makcorpsKey!);
    url.searchParams.set("name", name);

    const res = await fetch(url.toString(), { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const data: unknown = await res.json().catch(() => null);
    if (!Array.isArray(data)) return null;

    const geos = data.filter(
      (e): e is Record<string, unknown> =>
        !!e && typeof e === "object" && (e as Record<string, unknown>).type === "GEO"
    );
    if (geos.length === 0) return null;

    // Prefer a real city (placetype 10015); otherwise take the best GEO match.
    const city =
      geos.find((g) => {
        const details = g.details as Record<string, unknown> | undefined;
        return details?.placetype === PLACE_TYPE_CITY;
      }) ?? geos[0];

    const id = asString(city.document_id);
    if (!id) return null;
    // Only cache positives so a transient failure can be retried later.
    cache.set(key, id, env.cacheTtlSeconds);
    return id;
  }
}
